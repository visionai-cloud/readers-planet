import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AdminOrder, AdminOrderList } from '@rp/shared/admin-orders';
import type { CustomerOrder, PlacedOrder } from '@rp/shared/checkout';
import type { AdminBankAccount, PaymentMethods } from '@rp/shared/payments';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import type { ReceiptStore } from '../src/storage';
import { createUserWithPassword } from '../src/staff';
import { browserFor, enrolledStaff, PASSWORD, type Browser } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const stored = new Map<string, { body: Buffer; contentType: string }>();
const receipts: ReceiptStore = {
  put: async (path, body, contentType) => void stored.set(path, { body, contentType }),
  signedUrl: async (path, seconds) => `https://storage.example/signed/${path}?expires=${seconds}`,
};
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, receipts });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const A = '/api/v1/admin';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(300, 1)]);
const account = {
  accountTitle: 'Readers Planet',
  bankName: 'Sample Bank',
  accountNumber: '0123 4567 8901',
  iban: 'PK36SCBL0000001123456702',
  isActive: true,
};
let staff: Browser;
let edition: { id: string };
let placedCount = 0;

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  stored.clear();
  placedCount = 0;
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
      stockQty: 9,
      isDefault: true,
    },
  });
  await db.shippingZone.createMany({
    data: [
      { name: 'Lahore', cities: ['Lahore'], firstKgPaisa: 15_000, extraKgPaisa: 5_000, etaMinDays: 1, etaMaxDays: 2 },
      {
        name: 'Rest of Pakistan',
        cities: [],
        firstKgPaisa: 30_000,
        extraKgPaisa: 12_000,
        codAllowed: false,
        etaMinDays: 3,
        etaMaxDays: 6,
      },
    ],
  });
  staff = await enrolledStaff(app, db);
});

const addAccount = async (over: object = {}) => {
  const res = await staff('POST', `${A}/bank-accounts`, { ...account, ...over });
  expect(res.statusCode).toBe(201);
  return res.json() as AdminBankAccount;
};
const order = (over: object = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    payload: {
      checkoutId: `0190f1e6-7b5c-7cc0-8000-${String(++placedCount).padStart(12, '0')}`,
      items: [{ editionId: edition.id, quantity: 1 }],
      customerName: 'Sana Malik',
      phone: `0300 12345${String(placedCount).padStart(2, '0')}`,
      city: 'Lahore',
      area: 'F-10',
      line1: 'House 15',
      paymentMethod: 'BANK_TRANSFER',
      ...over,
    },
  });
const bankOrder = async () => {
  const res = await order();
  expect(res.statusCode).toBe(201);
  const placed = res.json() as PlacedOrder;
  const { id } = await db.order.findUniqueOrThrow({ where: { number: placed.number } });
  return { ...placed, id };
};
const upload = (o: PlacedOrder, body: Buffer = JPEG, type = 'image/jpeg', token = o.token) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/orders/${o.number}/receipt?token=${token}`,
    payload: body,
    headers: { 'content-type': type },
  });
/** The receipt staff see waiting on the order (what they open, then accept or reject). */
const waiting = async (orderId: string) =>
  (await db.payment.findFirstOrThrow({ where: { orderId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } })).id;
const customerView = async (o: PlacedOrder) =>
  (await app.inject({ url: `/api/v1/orders/${o.number}?token=${o.token}` })).json() as CustomerOrder;

describe('bank accounts', () => {
  it('are set by staff, and only active ones are shown to customers', async () => {
    const shown = await addAccount();
    const hidden = await addAccount({ bankName: 'Old Bank', isActive: false });
    expect(
      ((await staff('GET', `${A}/bank-accounts`)).json() as { accounts: AdminBankAccount[] }).accounts,
    ).toHaveLength(2);
    const methods = (await app.inject({ url: '/api/v1/payment-methods' })).json() as PaymentMethods;
    expect(methods.bankAccounts).toEqual([
      {
        id: shown.id,
        accountTitle: 'Readers Planet',
        bankName: 'Sample Bank',
        accountNumber: '0123 4567 8901',
        iban: 'PK36SCBL0000001123456702',
      },
    ]);
    expect((await staff('PATCH', `${A}/bank-accounts/${hidden.id}`, { ...account, isActive: true })).statusCode).toBe(
      200,
    );
    expect(((await app.inject({ url: '/api/v1/payment-methods' })).json() as PaymentMethods).bankAccounts).toHaveLength(
      2,
    );
    expect((await staff('DELETE', `${A}/bank-accounts/${hidden.id}`)).statusCode).toBe(200);
    expect(await db.bankAccount.count()).toBe(1);
  });
});

describe('paying by bank transfer', () => {
  it('is refused while the shop has no active bank account', async () => {
    const res = await order();
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: { code: 'CART_CHANGED', message: 'Bank transfer isn’t available right now.' },
    });
  });

  it('works where cash on delivery doesn’t, and cash on delivery is refused there only when chosen', async () => {
    await addAccount();
    const quote = await app.inject({
      method: 'POST',
      url: '/api/v1/checkout/quote',
      payload: { items: [{ editionId: edition.id, quantity: 1 }], city: 'Sukkur' },
    });
    expect(quote.json()).toMatchObject({ problems: [], delivery: { codAllowed: false } });
    expect((await order({ city: 'Sukkur' })).statusCode).toBe(201);
    const cod = await order({ city: 'Sukkur', paymentMethod: 'COD' });
    expect(cod.statusCode).toBe(409);
    expect(cod.json()).toMatchObject({
      error: { message: 'Cash on delivery isn’t available in Sukkur yet. Pay by bank transfer instead.' },
    });
  });

  it('shows the customer where to pay, takes their receipt, and waits for staff to check it', async () => {
    await addAccount();
    const o = await bankOrder();
    let view = await customerView(o);
    expect(view).toMatchObject({
      paymentMethod: 'BANK_TRANSFER',
      paymentStatus: 'UNPAID',
      payment: { receiptSentAt: null, lastRejection: null },
      bankAccounts: [expect.objectContaining({ accountTitle: 'Readers Planet', accountNumber: '0123 4567 8901' })],
    });

    const sent = await upload(o);
    expect(sent.statusCode).toBe(200);
    view = await customerView(o);
    expect(view.paymentStatus).toBe('AWAITING_VERIFICATION');
    expect(view.payment.receiptSentAt).not.toBeNull();
    const payment = await db.payment.findFirstOrThrow({ where: { orderId: o.id } });
    expect(payment).toMatchObject({ method: 'BANK_TRANSFER', status: 'PENDING', amountPaisa: 115_000 });
    expect(payment.receiptPath).toMatch(new RegExp(`^orders/${o.number}/[0-9a-f]{16}\\.jpg$`));
    expect(stored.get(payment.receiptPath!)).toEqual({ body: JPEG, contentType: 'image/jpeg' });

    // A PDF works too, and a second receipt replaces the first while it waits.
    expect((await upload(o, PDF, 'application/pdf')).statusCode).toBe(200);
    expect(await db.payment.count({ where: { orderId: o.id, status: 'PENDING' } })).toBe(1);
    // The first receipt stays on record, no longer waiting.
    expect(await db.payment.count({ where: { orderId: o.id, status: 'FAILED' } })).toBe(1);
  });

  it('takes a receipt only with the order’s link, only for bank transfer, and only a photo or PDF', async () => {
    await addAccount();
    const o = await bankOrder();
    expect((await upload(o, JPEG, 'image/jpeg', 'x'.repeat(32))).statusCode).toBe(404);
    const notImage = await upload(o, Buffer.from('<svg/>'), 'image/jpeg');
    expect(notImage.statusCode).toBe(400);
    expect(notImage.json()).toMatchObject({ error: { code: 'NOT_A_RECEIPT' } });
    const cod = (await order({ paymentMethod: 'COD' })).json() as PlacedOrder;
    const forCod = await upload(cod);
    expect(forCod.statusCode).toBe(409);
    expect(stored.size).toBe(0);
  });
});

describe('staff checking a payment', () => {
  it('see receipts to check in their own list, separate from cash-on-delivery calls', async () => {
    await addAccount();
    const o = await bankOrder();
    await order({ paymentMethod: 'COD' });
    const counts = (await staff('GET', `${A}/orders/counts`)).json();
    expect(counts).toMatchObject({ toConfirm: 1, toVerify: 0 });
    await upload(o);
    const list = (await staff('GET', `${A}/orders?view=to-verify`)).json() as AdminOrderList;
    expect(list.items.map((i) => i.number)).toEqual([o.number]);
    expect(list.counts).toMatchObject({ toConfirm: 1, toVerify: 1 });
  });

  it('open the receipt through a short-lived link, and mark the payment received, which confirms the order', async () => {
    await addAccount();
    const o = await bankOrder();
    await upload(o);
    const detail = (await staff('GET', `${A}/orders/${o.id}`)).json() as AdminOrder;
    expect(detail.actions).toEqual(['verify-payment', 'reject-payment']);
    expect(detail.payments).toEqual([
      expect.objectContaining({ method: 'BANK_TRANSFER', status: 'PENDING', amountPaisa: 115_000, hasReceipt: true }),
    ]);
    const receipt = await staff('GET', `${A}/payments/${detail.payments[0]!.id}/receipt`);
    expect(receipt.statusCode).toBe(302);
    expect(receipt.headers.location).toMatch(
      /^https:\/\/storage\.example\/signed\/orders\/\d+\/[0-9a-f]{16}\.jpg\?expires=300$/,
    );

    expect(
      (
        await staff('POST', `${A}/orders/${o.id}/verify-payment`, {
          paymentId: await waiting(o.id).catch(() => '00000000-0000-4000-8000-000000000000'),
        })
      ).statusCode,
    ).toBe(200);
    const after = (await staff('GET', `${A}/orders/${o.id}`)).json() as AdminOrder;
    expect(after).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID', actions: ['ship', 'cancel'] });
    expect(after.payments[0]).toMatchObject({ status: 'SUCCEEDED' });
    expect(after.events[0]).toMatchObject({ type: 'payment_verified' });
    expect((await customerView(o)).progress.confirmedAt).not.toBeNull();
  });

  it('reject a receipt with a reason the customer sees, and the customer can send another', async () => {
    await addAccount();
    const o = await bankOrder();
    await upload(o);
    const noReason = await staff('POST', `${A}/orders/${o.id}/reject-payment`, {
      paymentId: await waiting(o.id),
      reason: '',
    });
    expect(noReason.statusCode).toBe(400);
    expect(
      (
        await staff('POST', `${A}/orders/${o.id}/reject-payment`, {
          paymentId: await waiting(o.id),
          reason: 'The amount doesn’t match',
        })
      ).statusCode,
    ).toBe(200);
    const view = await customerView(o);
    expect(view).toMatchObject({ paymentStatus: 'UNPAID', payment: { lastRejection: 'The amount doesn’t match' } });
    expect((await db.payment.findFirstOrThrow({ where: { orderId: o.id } })).status).toBe('FAILED');

    expect((await upload(o)).statusCode).toBe(200);
    expect((await customerView(o)).payment.lastRejection).toBeNull();
  });

  it('shows the receipt waiting, not one it replaced in the same millisecond', async () => {
    await addAccount();
    const o = await bankOrder();
    await upload(o);
    await staff('POST', `${A}/orders/${o.id}/reject-payment`, { paymentId: await waiting(o.id), reason: 'No match.' });
    expect((await upload(o)).statusCode).toBe(200);
    expect((await upload(o, PDF, 'application/pdf')).statusCode).toBe(200);
    // The second receipt replaced the first in one transaction: give all three the same times, as can happen.
    const at = new Date();
    await db.payment.updateMany({ where: { orderId: o.id }, data: { createdAt: at, updatedAt: at } });

    const view = await customerView(o);
    expect(view.payment).toEqual({ receiptSentAt: at.toISOString(), lastRejection: null });
  });

  it('can’t mark a payment received twice, or before a receipt arrives', async () => {
    await addAccount();
    const o = await bankOrder();
    expect(
      (
        await staff('POST', `${A}/orders/${o.id}/verify-payment`, {
          paymentId: await waiting(o.id).catch(() => '00000000-0000-4000-8000-000000000000'),
        })
      ).statusCode,
    ).toBe(409);
    await upload(o);
    expect(
      (
        await staff('POST', `${A}/orders/${o.id}/verify-payment`, {
          paymentId: await waiting(o.id).catch(() => '00000000-0000-4000-8000-000000000000'),
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await staff('POST', `${A}/orders/${o.id}/verify-payment`, {
          paymentId: await waiting(o.id).catch(() => '00000000-0000-4000-8000-000000000000'),
        })
      ).statusCode,
    ).toBe(409);
    // Paid: no more receipts.
    expect((await upload(o)).statusCode).toBe(409);
  });

  it('are the only ones who can: every new staff route refuses signed-out callers and customers', async () => {
    const bank = await addAccount();
    const o = await bankOrder();
    await upload(o);
    const paymentId = (await db.payment.findFirstOrThrow()).id;
    await createUserWithPassword(db, {
      email: 'shopper@example.test',
      name: 'S',
      password: PASSWORD,
      role: 'CUSTOMER',
    });
    const shopper = browserFor(app);
    await shopper('POST', '/api/auth/sign-in/email', { email: 'shopper@example.test', password: PASSWORD });
    const routes: [string, string, object?][] = [
      ['GET', `${A}/bank-accounts`],
      ['POST', `${A}/bank-accounts`, account],
      ['PATCH', `${A}/bank-accounts/${bank.id}`, account],
      ['DELETE', `${A}/bank-accounts/${bank.id}`],
      ['POST', `${A}/orders/${o.id}/verify-payment`, { paymentId }],
      ['POST', `${A}/orders/${o.id}/reject-payment`, { paymentId, reason: 'x' }],
      ['POST', `${A}/orders/${o.id}/mark-refunded`, {}],
      ['GET', `${A}/payments/${paymentId}/receipt`],
    ];
    for (const [method, url, body] of routes) {
      const m = method as 'GET' | 'POST' | 'PATCH' | 'DELETE';
      expect([url, (await browserFor(app)(m, url, body)).statusCode]).toEqual([url, 401]);
      expect([url, (await shopper(m, url, body)).statusCode]).toEqual([url, 403]);
    }
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe('AWAITING_VERIFICATION');
  });
});

describe('after the first review', () => {
  it('acts only on the receipt staff opened: a newer one sent meanwhile makes it “changed”', async () => {
    await addAccount();
    const o = await bankOrder();
    await upload(o);
    const opened = await waiting(o.id);
    await upload(o, PDF, 'application/pdf');
    const stale = await staff('POST', `${A}/orders/${o.id}/verify-payment`, { paymentId: opened });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ error: { code: 'ORDER_CHANGED' } });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe('AWAITING_VERIFICATION');
    const current = await staff('POST', `${A}/orders/${o.id}/verify-payment`, { paymentId: await waiting(o.id) });
    expect(current.statusCode).toBe(200);
  });

  it('lists orders still waiting for their transfer, so their held stock isn’t forgotten', async () => {
    await addAccount();
    const o = await bankOrder();
    const list = (await staff('GET', `${A}/orders?view=awaiting-payment`)).json() as AdminOrderList;
    expect(list.items.map((i) => i.number)).toEqual([o.number]);
    expect(list.counts).toMatchObject({ awaitingPayment: 1, toVerify: 0 });
  });

  it('can’t be cancelled while a receipt waits to be checked, since the money may have arrived', async () => {
    await addAccount();
    const o = await bankOrder();
    await upload(o);
    const res = await staff('POST', `${A}/orders/${o.id}/cancel`, { reason: 'Customer asked' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: {
        code: 'RECEIPT_WAITING',
        message: 'A receipt is waiting to be checked. Mark the payment received or reject the receipt first.',
      },
    });
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({
      status: 'PENDING_CONFIRMATION',
      paymentStatus: 'AWAITING_VERIFICATION',
    });
    // Rejected, it can be cancelled.
    await staff('POST', `${A}/orders/${o.id}/reject-payment`, { paymentId: await waiting(o.id), reason: 'No match.' });
    expect((await staff('POST', `${A}/orders/${o.id}/cancel`, { reason: 'Customer asked' })).statusCode).toBe(200);
  });

  it('cancelling a paid order leaves a refund owed, until staff mark it refunded', async () => {
    await addAccount();
    const o = await bankOrder();
    await upload(o);
    await staff('POST', `${A}/orders/${o.id}/verify-payment`, { paymentId: await waiting(o.id) });
    await staff('POST', `${A}/orders/${o.id}/cancel`, { reason: 'Out of print after all' });
    let detail = (await staff('GET', `${A}/orders/${o.id}`)).json() as AdminOrder;
    expect(detail).toMatchObject({ status: 'CANCELLED', paymentStatus: 'PAID', actions: ['mark-refunded'] });
    expect(detail.events[0]).toMatchObject({
      type: 'cancelled',
      message: 'Out of print after all · Refund owed: Rs 1,150',
    });

    expect((await staff('POST', `${A}/orders/${o.id}/mark-refunded`, {})).statusCode).toBe(200);
    detail = (await staff('GET', `${A}/orders/${o.id}`)).json() as AdminOrder;
    expect(detail).toMatchObject({ paymentStatus: 'REFUNDED', actions: [] });
    expect(detail.payments.at(-1)).toMatchObject({ status: 'REFUNDED' });
    expect((await staff('POST', `${A}/orders/${o.id}/mark-refunded`, {})).statusCode).toBe(409);
  });

  it('still takes a receipt when every bank account has been hidden since the order', async () => {
    const shown = await addAccount();
    const o = await bankOrder();
    await staff('PATCH', `${A}/bank-accounts/${shown.id}`, { ...account, isActive: false });
    expect((await customerView(o)).bankAccounts).toEqual([]);
    expect((await upload(o)).statusCode).toBe(200);
  });

  it('takes at most 10 receipts an hour for one order', async () => {
    await addAccount();
    const o = await bankOrder();
    for (let i = 0; i < 10; i++) {
      expect((await upload(o, Buffer.concat([JPEG, Buffer.from([i])]))).statusCode).toBe(200);
    }
    const eleventh = await upload(o);
    expect(eleventh.statusCode).toBe(429);
    expect(eleventh.json()).toMatchObject({ error: { code: 'TOO_MANY_ATTEMPTS' } });
  });
});
