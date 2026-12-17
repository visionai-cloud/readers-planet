import { randomUUID } from 'node:crypto';
import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { CustomerOrder, PlacedOrder } from '@rp/shared/checkout';
import type { FastifyInstance } from 'fastify';
import type { PgBoss } from 'pg-boss';
import { afterAll, beforeEach, describe, expect, inject, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { EXPIRE_UNPAID_ORDERS, startJobs } from '../src/jobs';
import { cancelOrder, rejectPayment, verifyPayment } from '../src/orders/admin-orders';
import { expireUnpaidOrders } from '../src/orders/expiry';
import type { ReceiptStore } from '../src/storage';
import { TEST_AUTH } from './test-env';

const databaseUrl = inject('databaseUrl');
const db = createPrismaClient(databaseUrl);
const receipts: ReceiptStore = { put: async () => {}, signedUrl: async (path) => `https://storage.example/${path}` };
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, receipts });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const HOUR = 60 * 60 * 1000;
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const staffId = randomUUID();
let edition: { id: string };
let placed = 0;

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  placed = 0;
  const category = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  const work = await db.work.create({
    data: {
      slug: 'mindset',
      title: 'Mindset',
      originalLanguage: 'en',
      categories: { create: { categoryId: category.id, isPrimary: true } },
    },
  });
  edition = await db.edition.create({
    data: {
      workId: work.id,
      titleAsPrinted: 'Mindset',
      languageCode: 'en',
      format: 'PAPERBACK',
      pricePaisa: 100_000,
      stockQty: 5,
      isDefault: true,
    },
  });
  await db.shippingZone.create({
    data: { name: 'Pakistan', cities: [], firstKgPaisa: 15_000, extraKgPaisa: 5_000, etaMinDays: 1, etaMaxDays: 3 },
  });
  await db.bankAccount.create({
    data: { accountTitle: 'Readers Planet', bankName: 'Sample Bank', accountNumber: '0123 4567 8901' },
  });
});

const place = async (paymentMethod: 'BANK_TRANSFER' | 'COD' = 'BANK_TRANSFER', quantity = 2) => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    payload: {
      checkoutId: `0190f1e6-7b5c-7cc0-8000-${String(++placed).padStart(12, '0')}`,
      items: [{ editionId: edition.id, quantity }],
      customerName: 'Sana Malik',
      phone: `0300 12345${String(placed).padStart(2, '0')}`,
      city: 'Lahore',
      area: 'F-10',
      line1: 'House 15',
      paymentMethod,
    },
  });
  expect(res.statusCode, res.body).toBe(201);
  const order = res.json() as PlacedOrder;
  const { id } = await db.order.findUniqueOrThrow({ where: { number: order.number } });
  return { ...order, id };
};
const view = async (o: PlacedOrder) =>
  (await app.inject({ url: `/api/v1/orders/${o.number}?token=${o.token}` })).json() as CustomerOrder;
/** Moves an order's deadline into the past, as if its 48 hours were up. */
const overdue = (id: string) => db.order.update({ where: { id }, data: { payBy: new Date(Date.now() - 60_000) } });
const stock = async () => (await db.edition.findUniqueOrThrow({ where: { id: edition.id } })).stockQty;
const upload = (o: PlacedOrder) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/orders/${o.number}/receipt?token=${o.token}`,
    payload: JPEG,
    headers: { 'content-type': 'image/jpeg' },
  });
const waitingReceipt = async (orderId: string) =>
  (await db.payment.findFirstOrThrow({ where: { orderId, status: 'PENDING' } })).id;

describe('time to pay by bank transfer', () => {
  it('is 48 hours from the order, shown to the customer; cash on delivery has none', async () => {
    const before = Date.now();
    const bank = await place();
    const { payBy } = await db.order.findUniqueOrThrow({ where: { id: bank.id } });
    expect(payBy!.getTime()).toBeGreaterThanOrEqual(before + 48 * HOUR);
    expect(payBy!.getTime()).toBeLessThanOrEqual(Date.now() + 48 * HOUR);
    expect((await view(bank)).progress).toMatchObject({ payBy: payBy!.toISOString(), notPaidInTime: false });

    const cod = await place('COD');
    expect((await db.order.findUniqueOrThrow({ where: { id: cod.id } })).payBy).toBeNull();
    expect((await view(cod)).progress.payBy).toBeNull();
  });

  it('stops showing once a receipt is sent, and starts again, 48 hours from then, if staff reject it', async () => {
    const o = await place();
    await overdue(o.id);
    expect((await upload(o)).statusCode).toBe(200);
    expect((await view(o)).progress.payBy).toBeNull();

    const rejectedAt = Date.now();
    await rejectPayment(db, o.id, staffId, await waitingReceipt(o.id), 'The amount doesn’t match');
    const { payBy } = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(payBy!.getTime()).toBeGreaterThanOrEqual(rejectedAt + 48 * HOUR);
    expect((await view(o)).progress.payBy).toBe(payBy!.toISOString());
    expect(await expireUnpaidOrders(db)).toEqual([]);
  });
});

describe('orders not paid in time', () => {
  it('are cancelled, their copies put back on sale, and the customer told why', async () => {
    const o = await place();
    expect(await stock()).toBe(3);
    await overdue(o.id);

    expect(await expireUnpaidOrders(db)).toEqual([o.number]);
    const order = await db.order.findUniqueOrThrow({ where: { id: o.id }, include: { events: true } });
    expect(order).toMatchObject({ status: 'CANCELLED', paymentStatus: 'UNPAID' });
    expect(order.cancelledAt).not.toBeNull();
    expect(order.events.map((e) => [e.type, e.message, e.actorUserId])).toContainEqual([
      'expired',
      'Bank transfer not received within 48 hours',
      null,
    ]);
    expect(await stock()).toBe(5);
    const seen = await view(o);
    expect(seen).toMatchObject({ status: 'CANCELLED', bankAccounts: [] });
    expect(seen.progress).toMatchObject({ payBy: null, notPaidInTime: true });

    // A later run finds nothing more to do, and the copies aren't put back twice.
    expect(await expireUnpaidOrders(db)).toEqual([]);
    expect(await stock()).toBe(5);
  });

  it('are only said to be unpaid in time when the worker cancelled them, not when staff did for another reason', async () => {
    const o = await place();
    await overdue(o.id);
    // Past the deadline, but staff cancel first (the customer asked), before the worker runs.
    await cancelOrder(db, o.id, staffId, 'Customer asked to cancel');
    const seen = await view(o);
    expect(seen.status).toBe('CANCELLED');
    expect(seen.progress.notPaidInTime).toBe(false);
    const tracked = await app.inject({
      method: 'POST',
      url: '/api/v1/orders/track',
      payload: { number: String(o.number), phone: `0300 12345${String(placed).padStart(2, '0')}` },
    });
    expect(tracked.json()).toMatchObject({ progress: { notPaidInTime: false } });
  });

  it('leaves alone orders still in time, receipts waiting to be checked, paid orders and cash on delivery', async () => {
    const inTime = await place('BANK_TRANSFER', 1);
    const checking = await place('BANK_TRANSFER', 1);
    expect((await upload(checking)).statusCode).toBe(200);
    await overdue(checking.id);
    const paid = await place('BANK_TRANSFER', 1);
    expect((await upload(paid)).statusCode).toBe(200);
    await verifyPayment(db, paid.id, staffId, await waitingReceipt(paid.id));
    await overdue(paid.id);
    const cod = await place('COD', 1);
    await db.order.update({ where: { id: cod.id }, data: { placedAt: new Date(Date.now() - 100 * HOUR) } });

    expect(await expireUnpaidOrders(db)).toEqual([]);
    const statuses = await db.order.findMany({ select: { status: true }, orderBy: { number: 'asc' } });
    expect(statuses.map((s) => s.status)).toEqual([
      'PENDING_CONFIRMATION',
      'PENDING_CONFIRMATION',
      'CONFIRMED',
      'PENDING_CONFIRMATION',
    ]);
    expect((await view(inTime)).progress.notPaidInTime).toBe(false);
    expect(await stock()).toBe(1);
  });

  it('can’t be cancelled once a receipt arrives, even at the same moment', async () => {
    const o = await place();
    await overdue(o.id);
    // The run and the upload race: whichever commits first wins, and the order ends consistent either way.
    const [expired, sent] = await Promise.all([expireUnpaidOrders(db), upload(o)]);
    const order = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    if (expired.length) {
      expect(order.status).toBe('CANCELLED');
      expect(sent.statusCode).toBe(409);
      expect(await stock()).toBe(5);
    } else {
      expect(order).toMatchObject({ status: 'PENDING_CONFIRMATION', paymentStatus: 'AWAITING_VERIFICATION' });
      expect(sent.statusCode).toBe(200);
      expect(await stock()).toBe(3);
    }
  });

  it('are cancelled in batches, however many are due', async () => {
    await db.edition.update({ where: { id: edition.id }, data: { stockQty: 500 } });
    const orders = [];
    for (let i = 0; i < 3; i++) orders.push(await place('BANK_TRANSFER', 1));
    // 250 more, made directly: placing them through checkout would hit the per-address limit.
    const template = await db.order.findUniqueOrThrow({ where: { id: orders[0]!.id } });
    const {
      id: _id,
      number: _n,
      checkoutId: _c,
      accessTokenHash: _a,
      createdAt: _cr,
      updatedAt: _u,
      ...data
    } = template;
    await db.order.createMany({ data: Array.from({ length: 250 }, () => ({ ...data, payBy: new Date(0) })) });
    for (const o of orders) await overdue(o.id);

    expect(await expireUnpaidOrders(db)).toHaveLength(253);
    expect(await db.order.count({ where: { status: { not: 'CANCELLED' } } })).toBe(0);
  });
});

describe('the worker', () => {
  let boss: PgBoss | undefined;
  afterAll(() => boss?.stop({ graceful: false }));

  it('runs the job on the queue, and starts again without trouble', async () => {
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    // Twice, as after a restart: the queue and its tables already exist the second time.
    await (await startJobs({ db, connectionString: databaseUrl, log, schedule: false })).stop({ graceful: false });
    boss = await startJobs({ db, connectionString: databaseUrl, log, schedule: false });
    const o = await place();
    await overdue(o.id);

    await boss.send(EXPIRE_UNPAID_ORDERS);
    await vi.waitFor(
      async () => expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe('CANCELLED'),
      { timeout: 15_000, interval: 250 },
    );
    expect(log.info).toHaveBeenCalledWith({ orders: [o.number] }, 'cancelled bank-transfer orders not paid in time');
    expect(log.error).not.toHaveBeenCalled();
  });

  it('logs and reports a job that fails, before pg-boss retries it', async () => {
    await boss?.stop({ graceful: false });
    const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const reportError = vi.fn();
    const failure = new Error('database unavailable');
    const broken = { order: { findMany: () => Promise.reject(failure) } } as unknown as typeof db;
    boss = await startJobs({ db: broken, connectionString: databaseUrl, log, schedule: false, reportError });

    await boss.send(EXPIRE_UNPAID_ORDERS);
    await vi.waitFor(
      () => expect(log.error).toHaveBeenCalledWith({ err: failure, job: EXPIRE_UNPAID_ORDERS }, 'job failed'),
      { timeout: 15_000, interval: 250 },
    );
    expect(reportError).toHaveBeenCalledWith(failure, EXPIRE_UNPAID_ORDERS);
  });
});
