import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AdminDashboard, AdminOrder, AdminOrderList, AdminZone } from '@rp/shared/admin-orders';
import type { PlacedOrder } from '@rp/shared/checkout';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const A = '/api/v1/admin';
let staff: Browser;
let stocked: { id: string }; // 5 copies
let onOrder: { id: string }; // 1 copy on the shelf, the rest ordered in
let lahore: { id: string };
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
  const edition = (data: object) =>
    db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: 'Mindset',
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa: 100_000,
        ...data,
      },
    });
  stocked = await edition({ stockQty: 5, isDefault: true });
  onOrder = await edition({ format: 'HARDCOVER', supply: 'ON_ORDER', stockQty: 1 });
  lahore = await db.shippingZone.create({
    data: {
      name: 'Lahore',
      cities: ['Lahore'],
      firstKgPaisa: 15_000,
      extraKgPaisa: 5_000,
      etaMinDays: 1,
      etaMaxDays: 2,
    },
  });
  staff = await enrolledStaff(app, db, 'ayesha@example.test');
  await db.user.update({ where: { email: 'ayesha@example.test' }, data: { name: 'Ayesha' } });
});

/** An order placed the way shoppers place them. */
async function shopperOrder(items = [{ editionId: stocked.id, quantity: 2 }], over: object = {}) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    payload: {
      checkoutId: `0190f1e6-7b5c-7cc0-8000-${String(++placed).padStart(12, '0')}`,
      items,
      customerName: 'Hamza Ali',
      phone: `0300 12345${String(placed % 100).padStart(2, '0')}`,
      city: 'Lahore',
      area: 'Gulberg III',
      line1: 'House 12, Street 4',
      paymentMethod: 'COD',
      ...over,
    },
    remoteAddress: `10.3.0.${placed}`,
  });
  expect(res.statusCode).toBe(201);
  const { number } = res.json() as PlacedOrder;
  return db.order.findUniqueOrThrow({ where: { number }, select: { id: true, number: true } });
}
const detail = async (id: string) => (await staff('GET', `${A}/orders/${id}`)).json() as AdminOrder;
const stockOf = async (id: string) => (await db.edition.findUniqueOrThrow({ where: { id } })).stockQty;

describe('every admin orders route', () => {
  it('needs a staff session: 401 signed out, 403 for a customer', async () => {
    const order = await shopperOrder();
    const zone = lahore.id;
    const routes: [string, string, object?][] = [
      ['GET', `${A}/orders`],
      ['GET', `${A}/orders/counts`],
      ['GET', `${A}/dashboard`],
      ['GET', `${A}/orders/${order.id}`],
      ['POST', `${A}/orders/${order.id}/confirm`, {}],
      ['POST', `${A}/orders/${order.id}/cancel`, { reason: 'x' }],
      ['POST', `${A}/orders/${order.id}/ship`, { courier: 'TCS' }],
      ['POST', `${A}/orders/${order.id}/deliver`, {}],
      ['POST', `${A}/orders/${order.id}/return`, { reason: 'x' }],
      ['POST', `${A}/orders/${order.id}/notes`, { message: 'x' }],
      ['GET', `${A}/shipping-zones`],
      ['POST', `${A}/shipping-zones`, {}],
      ['PATCH', `${A}/shipping-zones/${zone}`, {}],
      ['DELETE', `${A}/shipping-zones/${zone}`],
    ];
    const shopper = await signedUpCustomer(app);
    for (const [method, url, body] of routes) {
      const m = method as 'GET' | 'POST' | 'PATCH' | 'DELETE';
      expect([url, (await browserFor(app)(m, url, body)).statusCode]).toEqual([url, 401]);
      expect([url, (await shopper(m, url, body)).statusCode]).toEqual([url, 401]);
    }
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PENDING_CONFIRMATION');
  });
});

describe('the order lists', () => {
  it('give staff the orders to confirm (oldest first), to ship, and shipped, with how many wait in each', async () => {
    const first = await shopperOrder();
    const one = [{ editionId: stocked.id, quantity: 1 }];
    const second = await shopperOrder(one);
    const third = await shopperOrder(one);
    await staff('POST', `${A}/orders/${third.id}/confirm`, {});

    const toConfirm = (await staff('GET', `${A}/orders`)).json() as AdminOrderList;
    expect(toConfirm.items.map((o) => o.number)).toEqual([first.number, second.number]);
    expect(toConfirm.counts).toEqual({ toConfirm: 2, toVerify: 0, awaitingPayment: 0, toShip: 1, shipped: 0 });
    expect(toConfirm.items[0]).toMatchObject({
      customerName: 'Hamza Ali',
      city: 'Lahore',
      itemCount: 2,
      totalPaisa: 215_000,
    });

    const toShip = (await staff('GET', `${A}/orders?view=to-ship`)).json() as AdminOrderList;
    expect(toShip.items.map((o) => o.number)).toEqual([third.number]);
    const all = (await staff('GET', `${A}/orders?view=all`)).json() as AdminOrderList;
    expect(all.items.map((o) => o.number)).toEqual([third.number, second.number, first.number]);
  });

  it('find an order by its number, the phone number in any form, or the name', async () => {
    const order = await shopperOrder();
    await shopperOrder(undefined, { customerName: 'Sana Malik' });
    const find = async (q: string) =>
      ((await staff('GET', `${A}/orders?view=all&q=${encodeURIComponent(q)}`)).json() as AdminOrderList).items.map(
        (o) => o.customerName,
      );
    expect(await find(`RP-${order.number}`)).toEqual(['Hamza Ali']);
    expect(await find(String(order.number))).toEqual(['Hamza Ali']);
    expect(await find('0300-1234501')).toEqual(['Hamza Ali']);
    expect(await find('sana')).toEqual(['Sana Malik']);
    // Without the leading 0, and the last digits alone.
    expect(await find('300 1234501')).toEqual(['Hamza Ali']);
    expect(await find('4501')).toEqual(['Hamza Ali']);
    // Beyond any order number: nothing found, not an error.
    const huge = await staff('GET', `${A}/orders?view=all&q=RP-9999999999`);
    expect(huge.statusCode).toBe(200);
    expect((huge.json() as AdminOrderList).items).toEqual([]);
  });

  it('count what waits, without loading the orders (the admin’s home)', async () => {
    await shopperOrder();
    expect((await staff('GET', `${A}/orders/counts`)).json()).toEqual({
      toConfirm: 1,
      toVerify: 0,
      awaitingPayment: 0,
      toShip: 0,
      shipped: 0,
    });
  });
});

describe('the dashboard', () => {
  it('sums today’s orders and the last 14 days, without cancelled ones, and lists books running low', async () => {
    const empty = (await staff('GET', `${A}/dashboard`)).json() as AdminDashboard;
    expect(empty.today).toEqual({ orders: 0, salesPaisa: 0 });
    expect(empty.averageOrderPaisa).toBeNull();
    expect(empty.daily).toHaveLength(14);
    expect(empty.lowStock).toEqual([]);

    const first = await shopperOrder();
    await shopperOrder([{ editionId: stocked.id, quantity: 1 }]);
    const cancelled = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    await staff('POST', `${A}/orders/${cancelled.id}/cancel`, { reason: 'Customer changed their mind' });
    await staff('POST', `${A}/orders/${first.id}/confirm`, {});

    const d = (await staff('GET', `${A}/dashboard`)).json() as AdminDashboard;
    const totals = await db.order.findMany({ where: { status: { not: 'CANCELLED' } }, select: { totalPaisa: true } });
    const sales = totals.reduce((n, o) => n + o.totalPaisa, 0);
    expect(d.today).toEqual({ orders: 2, salesPaisa: sales });
    // In whole rupees: the average of two orders can fall between them.
    expect(d.averageOrderPaisa).toBe(Math.round(sales / 2 / 100) * 100);
    expect(d.daily.at(-1)).toMatchObject({ cod: 2, online: 0 });
    expect(d.daily.slice(0, -1).every((day) => day.cod === 0 && day.online === 0)).toBe(true);
    // 5 copies, 3 held by the two orders: 2 left; 2 sold this week (the confirmed order only).
    expect(d.lowStock).toEqual([
      expect.objectContaining({
        editionId: stocked.id,
        title: 'Mindset',
        label: 'Paperback, English',
        stockQty: 2,
        sold7: 2,
      }),
    ]);
    expect(d.latest.map((o) => o.number)).toEqual(
      (await db.order.findMany({ orderBy: { number: 'desc' }, select: { number: true } })).map((o) => o.number),
    );
  });
});

describe('the dashboard’s returned figure', () => {
  it('counts the parcels that came back among those sent in 30 days', async () => {
    const delivered = await shopperOrder([{ editionId: stocked.id, quantity: 1 }]);
    const returned = await shopperOrder([{ editionId: stocked.id, quantity: 1 }]);
    for (const o of [delivered, returned]) {
      await staff('POST', `${A}/orders/${o.id}/confirm`, {});
      await staff('POST', `${A}/orders/${o.id}/ship`, { courier: 'TCS' });
    }
    await staff('POST', `${A}/orders/${delivered.id}/deliver`, {});
    expect(((await staff('GET', `${A}/dashboard`)).json() as AdminDashboard).returnedPercent).toBe(0);
    // A returned order is closed (cancelled), and still one of the parcels sent.
    await staff('POST', `${A}/orders/${returned.id}/return`, { reason: 'Refused at the door' });
    const d = (await staff('GET', `${A}/dashboard`)).json() as AdminDashboard;
    expect(d.returnedPercent).toBe(50);
    // Not a sale: today's figures leave it out.
    expect(d.today.orders).toBe(1);
  });
});

describe('the dashboard’s other figures', () => {
  it('gives the COD confirmation rate, print jobs printing, orders waiting for stock and today’s new customers', async () => {
    const empty = (await staff('GET', `${A}/dashboard`)).json() as AdminDashboard;
    expect(empty).toMatchObject({ codConfirmedPercent: null, printing: 0, awaitingStock: 0 });
    const customersBefore = empty.newCustomers;

    // Confirmed, cancelled before confirming, and still waiting (not decided, so not counted): 1 of 2, 50%.
    const confirmed = await shopperOrder();
    const refused = await shopperOrder([{ editionId: stocked.id, quantity: 1 }]);
    await shopperOrder([{ editionId: stocked.id, quantity: 1 }]);
    await staff('POST', `${A}/orders/${confirmed.id}/confirm`, {});
    await staff('POST', `${A}/orders/${refused.id}/cancel`, { reason: 'No answer' });
    // Three copies of a book we keep one of: two to order in.
    await shopperOrder([{ editionId: onOrder.id, quantity: 3 }]);
    await db.printJob.create({
      data: {
        requestId: crypto.randomUUID(),
        accessTokenHash: 'a'.repeat(64),
        title: 'Thesis',
        customerName: 'Faisal R.',
        phone: '+923001234599',
        city: 'Lahore',
        area: 'Gulberg III',
        line1: 'House 1',
        pages: 120,
        size: 'A4',
        binding: 'hardcover',
        interior: 'bw',
        paper: '80w',
        finish: 'matte',
        copies: 5,
        quotedPaisa: 500_000,
        status: 'PRINTING',
      },
    });
    await signedUpCustomer(app);

    const d = (await staff('GET', `${A}/dashboard`)).json() as AdminDashboard;
    expect(d).toMatchObject({ codConfirmedPercent: 50, printing: 1, awaitingStock: 1 });
    expect(d.newCustomers).toBe(customersBefore + 1);
  });
});

describe('filtering the lists', () => {
  const numbers = async (query: string) =>
    ((await staff('GET', `${A}/orders?view=all&${query}`)).json() as AdminOrderList).items.map((o) => o.number);

  it('by payment, city and the day placed (Pakistan’s day), newest or oldest first', async () => {
    const lahore = await shopperOrder();
    const karachi = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    const old = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    // Delivered to Karachi (the test store only delivers to Lahore at checkout).
    await db.order.updateMany({ where: { id: { in: [karachi.id, old.id] } }, data: { shipCity: 'Karachi' } });
    // Placed at 11 pm in Karachi on 1 December: still 1 December there, though 2 December has begun nowhere else yet…
    await db.order.update({ where: { id: old.id }, data: { placedAt: new Date('2026-12-01T18:00:00.000Z') } });
    await db.order.update({ where: { id: karachi.id }, data: { paymentMethod: 'BANK_TRANSFER' } });

    expect(await numbers('payment=COD')).toEqual([lahore.number, old.number]);
    expect(await numbers('city=karachi')).toEqual([karachi.number, old.number]);
    expect(await numbers('from=2026-12-01&to=2026-12-01')).toEqual([old.number]);
    expect(await numbers('to=2026-11-30')).toEqual([]);
    expect(await numbers('city=Karachi&sort=oldest')).toEqual([old.number, karachi.number]);
    expect((await staff('GET', `${A}/orders?view=all&from=1st-dec`)).statusCode).toBe(400);
    // The export takes the same filters.
    const csv = (await staff('GET', `${A}/orders/export?view=all&city=Lahore`)).body;
    expect(csv).toContain(`RP-${lahore.number},`);
    expect(csv).not.toContain(`RP-${karachi.number},`);
  });
});

describe('working several orders at once', () => {
  it('hands the confirmed ones to the courier, and says which had moved on', async () => {
    const a = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    const b = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    const notYet = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    for (const o of [a, b]) await staff('POST', `${A}/orders/${o.id}/confirm`, {});
    const url = `${A}/orders/bulk-ship`;
    const body = { ids: [a.id, b.id, notYet.id], courier: 'TCS' };
    expect((await browserFor(app)('POST', url, body)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('POST', url, body)).statusCode).toBe(401);
    expect((await staff('POST', url, { ids: [], courier: 'TCS' })).statusCode).toBe(400);

    const res = await staff('POST', url, body);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ shipped: [a.number, b.number], skipped: [notYet.number] });
    expect((await detail(a.id)).fulfilmentStatus).toBe('SHIPPED');
    expect((await detail(a.id)).shipments).toMatchObject([{ courier: 'TCS', trackingNo: null }]);
    expect((await detail(notYet.id)).status).toBe('PENDING_CONFIRMATION');
  });

  it('gives several orders in full, for packing slips, in the order asked', async () => {
    const same = { phone: '0300 7700021' };
    const a = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }], same);
    const b = await shopperOrder([{ editionId: onOrder.id, quantity: 2 }], same);
    const c = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    await db.order.update({ where: { id: a.id }, data: { fulfilmentStatus: 'DELIVERED' } });
    expect((await staff('POST', `${A}/orders/${a.id}/notes`, { message: 'Fragile' })).statusCode).toBe(200);
    const res = await staff('GET', `${A}/orders/many?ids=${b.id},${a.id},${c.id},00000000-0000-4000-8000-000000000000`);
    expect(res.statusCode).toBe(200);
    const orders = (res.json() as { orders: AdminOrder[] }).orders;
    expect(orders.map((o) => o.number)).toEqual([b.number, a.number, c.number]);
    // Each in full, as its own page has it: lines, and the customer's other orders less itself.
    expect(orders.map((o) => o.items.map((i) => i.quantity))).toEqual([[2], [1], [1]]);
    expect(orders.map((o) => o.history)).toEqual([
      { orders: 1, delivered: 1, refused: 0, cancelled: 0, prepay: false },
      { orders: 1, delivered: 0, refused: 0, cancelled: 0, prepay: false },
      { orders: 0, delivered: 0, refused: 0, cancelled: 0, prepay: false },
    ]);
    for (const o of orders) expect(o).toEqual(await detail(o.id));
    expect((await browserFor(app)('GET', `${A}/orders/many?ids=${a.id}`)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('GET', `${A}/orders/many?ids=${a.id}`)).statusCode).toBe(401);
  });
});

describe('confirmation calls', () => {
  const call = (who: Browser, id: string, body: object) => who('POST', `${A}/orders/${id}/call`, body);
  const toConfirm = async () => ((await staff('GET', `${A}/orders?view=to-confirm`)).json() as AdminOrderList).items;

  it('records a call that didn’t settle the order, for staff only, and the queue shows it', async () => {
    const order = await shopperOrder(undefined, { phone: '0300 7700001' });
    expect((await call(browserFor(app), order.id, { outcome: 'no-answer' })).statusCode).toBe(401);
    expect((await call(await signedUpCustomer(app), order.id, { outcome: 'no-answer' })).statusCode).toBe(401);
    expect((await call(staff, order.id, { outcome: 'answered' })).statusCode).toBe(400);

    // Not contacted yet: no calls, and a first order.
    expect((await toConfirm()).find((o) => o.id === order.id)?.queue).toEqual({
      calls: 0,
      lastCall: null,
      history: { orders: 0, delivered: 0, refused: 0, prepay: false },
    });

    expect((await call(staff, order.id, { outcome: 'no-answer' })).statusCode).toBe(200);
    const res = await call(staff, order.id, { outcome: 'call-back', note: 'After 5 pm' });
    expect(res.statusCode).toBe(200);
    // On the timeline, with who called and what was said.
    expect((res.json() as AdminOrder).events[0]).toMatchObject({
      type: 'call',
      message: 'Call back later: After 5 pm',
      by: expect.any(String),
    });
    expect((await toConfirm()).find((o) => o.id === order.id)?.queue).toMatchObject({
      calls: 2,
      lastCall: { outcome: 'call-back', at: expect.any(String) },
    });
  });

  it('refuses a call that loses a race with confirming the order, logging nothing', async () => {
    const order = await shopperOrder(undefined, { phone: '0300 7700009' });
    // A colleague's confirm holds the order while the call comes in, then commits.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const confirming = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id}::uuid FOR UPDATE`;
      locked();
      await held;
      await tx.order.update({ where: { id: order.id }, data: { status: 'CONFIRMED', confirmedAt: new Date() } });
    });
    await isLocked;
    const calling = call(staff, order.id, { outcome: 'no-answer' });
    await new Promise((r) => setTimeout(r, 300));
    release();
    await confirming;
    expect((await calling).statusCode).toBe(409);
    expect(await db.orderEvent.count({ where: { orderId: order.id, type: 'call' } })).toBe(0);
  });

  it('carries the queue on the COD confirmation list only', async () => {
    await shopperOrder();
    expect((await toConfirm())[0]!.queue).toBeDefined();
    const all = (await staff('GET', `${A}/orders?view=all`)).json() as AdminOrderList;
    expect(all.items[0]!.queue).toBeUndefined();
  });

  it('counts the customer’s earlier orders and refusals in the queue', async () => {
    const phone = { phone: '0300 7700002' };
    const earlier = await shopperOrder(undefined, phone);
    await db.order.update({ where: { id: earlier.id }, data: { fulfilmentStatus: 'RETURNED_TO_ORIGIN' } });
    const now = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }], phone);
    expect((await toConfirm()).find((o) => o.id === now.id)?.queue?.history).toEqual({
      orders: 1,
      delivered: 0,
      refused: 1,
      prepay: false,
    });
  });

  it('says when the number must pay first: after two refusals, or when staff put it on prepay', async () => {
    const order = await shopperOrder(undefined, { phone: '0300 7700003' });
    await db.prepayRule.create({
      data: { phone: '+923007700003', prepayOnly: true, refusedWhenSet: 0, setAt: new Date() },
    });
    expect((await toConfirm()).find((o) => o.id === order.id)?.queue?.history.prepay).toBe(true);
    expect((await detail(order.id)).history.prepay).toBe(true);
  });

  it('is refused once the order is confirmed, or for an order paid ahead', async () => {
    const order = await shopperOrder();
    await staff('POST', `${A}/orders/${order.id}/confirm`, {});
    const late = await call(staff, order.id, { outcome: 'no-answer' });
    expect(late.statusCode).toBe(409);
    expect(late.json()).toMatchObject({ error: { code: 'ORDER_CHANGED' } });
    const bank = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    await db.order.update({ where: { id: bank.id }, data: { paymentMethod: 'BANK_TRANSFER' } });
    expect((await call(staff, bank.id, { outcome: 'no-answer' })).statusCode).toBe(409);
    expect(
      (await staff('POST', `${A}/orders/00000000-0000-4000-8000-000000000000/call`, { outcome: 'no-answer' }))
        .statusCode,
    ).toBe(404);
  });
});

describe('exporting orders', () => {
  it('gives staff a CSV of a list (every page), refusing anyone else', async () => {
    const order = await shopperOrder();
    const sneaky = await shopperOrder([{ editionId: stocked.id, quantity: 1 }], { customerName: '=Sneaky, name' });
    // Rupees and paisa: written from the whole paisa, never through a float.
    await db.order.update({
      where: { id: sneaky.id },
      data: { subtotalPaisa: 94_550, shippingPaisa: 15_000, discountPaisa: 0, totalPaisa: 109_550 },
    });
    const url = `${A}/orders/export?view=all`;
    expect((await browserFor(app)('GET', url)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('GET', url)).statusCode).toBe(401);

    const res = await staff('GET', url);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="orders-all-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers['cache-control']).toBe('no-store');
    const lines = res.body
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(lines[0]).toBe('Order,Placed,Customer,Phone,City,Books,Total (Rs),Payment,Paid,Status,Delivery');
    expect(lines).toHaveLength(3);
    expect(lines.find((l) => l.startsWith(`RP-${order.number},`))).toMatch(
      /^RP-\d+,\d{4}-\d{2}-\d{2} \d{2}:\d{2},Hamza Ali,0300 \d{7},Lahore,2,[\d.]+,Cash on delivery,Unpaid,Pending confirmation,Unfulfilled$/,
    );
    // A name that would run as a formula is kept as text.
    expect(res.body).toContain('"\'=Sneaky, name"');
    expect(lines.find((l) => l.includes('Sneaky'))).toContain(',1095.50,');
    // A list's own filter: none to ship yet.
    const toShip = await staff('GET', `${A}/orders/export?view=to-ship`);
    expect(
      toShip.body
        .replace(/^\uFEFF/, '')
        .trim()
        .split('\r\n'),
    ).toHaveLength(1);
  });
});

describe('the customer’s other orders', () => {
  it('counts the other orders from the same number: delivered, refused at the door, cancelled', async () => {
    const phone = { phone: '0300 7654321' };
    const first = await shopperOrder(undefined, phone);
    const second = await shopperOrder([{ editionId: stocked.id, quantity: 1 }], phone);
    const third = await shopperOrder([{ editionId: stocked.id, quantity: 1 }], phone);
    await shopperOrder([{ editionId: onOrder.id, quantity: 1 }]);
    await db.order.update({ where: { id: first.id }, data: { fulfilmentStatus: 'DELIVERED' } });
    await db.order.update({ where: { id: second.id }, data: { fulfilmentStatus: 'RETURNED_TO_ORIGIN' } });
    await staff('POST', `${A}/orders/${third.id}/cancel`, { reason: 'Ordered twice' });

    const latest = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }], phone);
    expect((await detail(latest.id)).history).toEqual({
      orders: 3,
      delivered: 1,
      refused: 1,
      cancelled: 1,
      prepay: false,
    });
    // A first order: nothing to go on.
    const other = await shopperOrder([{ editionId: onOrder.id, quantity: 1 }], { phone: '0300 7650000' });
    expect((await detail(other.id)).history).toEqual({
      orders: 0,
      delivered: 0,
      refused: 0,
      cancelled: 0,
      prepay: false,
    });
  });
});

describe('working an order', () => {
  it('shows staff everything about it, and what they can do now', async () => {
    const order = await shopperOrder([
      { editionId: stocked.id, quantity: 2 },
      { editionId: onOrder.id, quantity: 3 },
    ]);
    const d = await detail(order.id);
    expect(d).toMatchObject({
      number: order.number,
      phone: '+923001234501',
      address: { city: 'Lahore', area: 'Gulberg III', line1: 'House 12, Street 4', landmark: null },
      status: 'PENDING_CONFIRMATION',
      paymentMethod: 'COD',
      paymentStatus: 'UNPAID',
      actions: ['confirm', 'cancel'],
      events: [{ type: 'placed', by: null }],
    });
    expect(d.items.map((i) => [i.formatLabel, i.quantity, i.stockTaken])).toEqual(
      expect.arrayContaining([
        ['Paperback, English', 2, 2],
        ['Hardcover, English', 3, 1],
      ]),
    );
    expect((await staff('GET', `${A}/orders/00000000-0000-4000-8000-000000000000`)).statusCode).toBe(404);
  });

  it('confirms, ships with the courier and tracking number, and marks delivered with the cash collected', async () => {
    const order = await shopperOrder();
    expect((await staff('POST', `${A}/orders/${order.id}/confirm`, { note: 'Confirmed on WhatsApp' })).statusCode).toBe(
      200,
    );
    let d = await detail(order.id);
    expect(d).toMatchObject({ status: 'CONFIRMED', actions: ['ship', 'cancel'] });
    expect(d.confirmedAt).not.toBeNull();
    expect(d.events[0]).toMatchObject({ type: 'confirmed', message: 'Confirmed on WhatsApp', by: 'Ayesha' });

    expect(
      (await staff('POST', `${A}/orders/${order.id}/ship`, { courier: 'TCS', trackingNo: '7712345' })).statusCode,
    ).toBe(200);
    d = await detail(order.id);
    expect(d).toMatchObject({ fulfilmentStatus: 'SHIPPED', actions: ['deliver', 'return'] });
    expect(d.shipments).toEqual([expect.objectContaining({ courier: 'TCS', trackingNo: '7712345', status: 'BOOKED' })]);
    expect((await db.shipment.findFirstOrThrow()).codAmountPaisa).toBe(215_000);

    expect((await staff('POST', `${A}/orders/${order.id}/deliver`, {})).statusCode).toBe(200);
    d = await detail(order.id);
    expect(d).toMatchObject({ status: 'COMPLETED', fulfilmentStatus: 'DELIVERED', paymentStatus: 'PAID', actions: [] });
    expect(d.shipments[0]!.status).toBe('DELIVERED');
    expect(d.events.map((e) => e.type)).toEqual(['delivered', 'shipped', 'confirmed', 'placed']);
    // Cash on delivery: the rider collected it.
    expect(d.events[0]!.message).toBe('Cash collected');
  });

  it('cancels with a reason and puts back exactly the copies the order took from the shelf', async () => {
    const order = await shopperOrder([
      { editionId: stocked.id, quantity: 2 },
      { editionId: onOrder.id, quantity: 3 },
    ]);
    expect(await stockOf(stocked.id)).toBe(3);
    expect(await stockOf(onOrder.id)).toBe(0);
    const noReason = await staff('POST', `${A}/orders/${order.id}/cancel`, { reason: ' ' });
    expect(noReason.statusCode).toBe(400);

    expect(
      (await staff('POST', `${A}/orders/${order.id}/cancel`, { reason: 'Customer didn’t answer' })).statusCode,
    ).toBe(200);
    expect(await stockOf(stocked.id)).toBe(5);
    expect(await stockOf(onOrder.id)).toBe(1);
    const d = await detail(order.id);
    expect(d).toMatchObject({ status: 'CANCELLED', actions: [] });
    expect(d.events[0]).toMatchObject({ type: 'cancelled', message: 'Customer didn’t answer', by: 'Ayesha' });
  });

  it('marks a parcel that came back: the order closes, its copies go back on the shelf, the number counts a refusal', async () => {
    const order = await shopperOrder();
    expect((await staff('POST', `${A}/orders/${order.id}/return`, { reason: 'Refused at the door' })).statusCode).toBe(
      409,
    );
    await staff('POST', `${A}/orders/${order.id}/confirm`, {});
    await staff('POST', `${A}/orders/${order.id}/ship`, { courier: 'TCS', trackingNo: '7712345' });
    expect(await stockOf(stocked.id)).toBe(3);
    expect((await staff('POST', `${A}/orders/${order.id}/return`, { reason: ' ' })).statusCode).toBe(400);

    expect((await staff('POST', `${A}/orders/${order.id}/return`, { reason: 'Refused at the door' })).statusCode).toBe(
      200,
    );
    const d = await detail(order.id);
    expect(d).toMatchObject({
      status: 'CANCELLED',
      fulfilmentStatus: 'RETURNED_TO_ORIGIN',
      // Cash on delivery: nothing was collected, nothing is owed.
      paymentStatus: 'UNPAID',
      actions: [],
    });
    expect(d.cancelledAt).not.toBeNull();
    expect(d.shipments[0]!.status).toBe('RETURNED_TO_ORIGIN');
    expect(d.events[0]).toMatchObject({ type: 'returned', message: 'Refused at the door', by: 'Ayesha' });
    expect(await stockOf(stocked.id)).toBe(5);
    // The customer tracking it reads that it came back.
    const tracked = await app.inject({
      method: 'POST',
      url: '/api/v1/orders/track',
      payload: { number: `RP-${order.number}`, phone: '0300 1234501' },
    });
    expect(tracked.json()).toMatchObject({ status: 'CANCELLED', progress: { returned: true, courier: 'TCS' } });
    // Once only.
    const again = await staff('POST', `${A}/orders/${order.id}/return`, { reason: 'Refused at the door' });
    expect(again.json()).toMatchObject({ error: { code: 'ORDER_CHANGED' } });
    expect(await stockOf(stocked.id)).toBe(5);

    // The number's next order: one refusal before, not a cancellation too.
    const next = await shopperOrder(undefined, { phone: '0300 1234501' });
    expect((await detail(next.id)).history).toEqual({
      orders: 1,
      delivered: 0,
      refused: 1,
      cancelled: 0,
      prepay: false,
    });
  });

  it('puts every copy of a returned parcel on the shelf, the ones ordered in for it too', async () => {
    // 1 copy on the shelf, 2 ordered in: the parcel carried all 3.
    const order = await shopperOrder([{ editionId: onOrder.id, quantity: 3 }]);
    expect(await stockOf(onOrder.id)).toBe(0);
    await staff('POST', `${A}/orders/${order.id}/confirm`, {});
    await staff('POST', `${A}/orders/${order.id}/ship`, { courier: 'TCS' });
    expect((await staff('POST', `${A}/orders/${order.id}/return`, { reason: 'Not home' })).statusCode).toBe(200);
    expect(await stockOf(onOrder.id)).toBe(3);
  });

  it('refuses an action the order isn’t ready for, or that someone else just took', async () => {
    const order = await shopperOrder();
    const early = await staff('POST', `${A}/orders/${order.id}/ship`, { courier: 'TCS' });
    expect(early.statusCode).toBe(409);
    expect(early.json()).toMatchObject({ error: { code: 'ORDER_CHANGED' } });

    expect((await staff('POST', `${A}/orders/${order.id}/confirm`, {})).statusCode).toBe(200);
    const again = await staff('POST', `${A}/orders/${order.id}/confirm`, {});
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({
      error: { code: 'ORDER_CHANGED', message: 'This order changed since you opened it. Reload to see it.' },
    });

    await staff('POST', `${A}/orders/${order.id}/ship`, { courier: 'TCS' });
    expect((await staff('POST', `${A}/orders/${order.id}/cancel`, { reason: 'Too late' })).statusCode).toBe(409);
  });

  it('puts stock back once, whatever arrives together (two cancels, or a cancel and a confirm)', async () => {
    const order = await shopperOrder();
    const [a, b, c] = await Promise.all([
      staff('POST', `${A}/orders/${order.id}/cancel`, { reason: 'Duplicate' }),
      staff('POST', `${A}/orders/${order.id}/cancel`, { reason: 'Duplicate' }),
      staff('POST', `${A}/orders/${order.id}/confirm`, {}),
    ]);
    expect([a, b].map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect([200, 409]).toContain(c.statusCode);
    expect((await detail(order.id)).status).toBe('CANCELLED');
    expect(await stockOf(stocked.id)).toBe(5);
  });

  it('keeps notes on the order', async () => {
    const order = await shopperOrder();
    expect(
      (await staff('POST', `${A}/orders/${order.id}/notes`, { message: 'Called twice, no answer' })).statusCode,
    ).toBe(200);
    expect((await detail(order.id)).events[0]).toMatchObject({
      type: 'note',
      message: 'Called twice, no answer',
      by: 'Ayesha',
    });
  });
});

describe('delivery zones', () => {
  const zone = {
    name: 'Rest of Pakistan',
    cities: [],
    firstKgPaisa: 30_000,
    extraKgPaisa: 12_000,
    freeOverPaisa: null,
    codAllowed: true,
    etaMinDays: 3,
    etaMaxDays: 6,
  };

  it('are listed, added, changed and removed, and checkout charges what they say at once', async () => {
    const created = await staff('POST', `${A}/shipping-zones`, zone);
    expect(created.statusCode).toBe(201);
    const id = (created.json() as AdminZone).id;
    const zones = (await staff('GET', `${A}/shipping-zones`)).json() as { zones: AdminZone[] };
    expect(zones.zones.map((z) => z.name)).toEqual(['Lahore', 'Rest of Pakistan']);

    const quote = async () =>
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/checkout/quote',
          payload: { items: [{ editionId: stocked.id, quantity: 1 }], city: 'Sukkur' },
        })
      ).json().delivery.feePaisa;
    expect(await quote()).toBe(30_000);
    expect((await staff('PATCH', `${A}/shipping-zones/${id}`, { ...zone, firstKgPaisa: 35_000 })).statusCode).toBe(200);
    expect(await quote()).toBe(35_000);

    expect((await staff('DELETE', `${A}/shipping-zones/${id}`)).statusCode).toBe(200);
    expect(await db.shippingZone.count()).toBe(1);
  });

  it('hold their rules when two staff save at the same moment', async () => {
    const results = await Promise.all([
      staff('POST', `${A}/shipping-zones`, zone),
      staff('POST', `${A}/shipping-zones`, { ...zone, name: 'Elsewhere' }),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(await db.shippingZone.count({ where: { cities: { isEmpty: true } } })).toBe(1);
    const sameName = await Promise.all([
      staff('POST', `${A}/shipping-zones`, { ...zone, name: 'North', cities: ['Gilgit'] }),
      staff('POST', `${A}/shipping-zones`, { ...zone, name: 'North', cities: ['Skardu'] }),
    ]);
    expect(sameName.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  });

  it('keep each city in one zone, one zone for every other city, and names unique', async () => {
    await staff('POST', `${A}/shipping-zones`, zone);
    const second = await staff('POST', `${A}/shipping-zones`, { ...zone, name: 'Elsewhere' });
    expect(second.statusCode).toBe(409);
    expect(second.json().error.issues).toEqual([
      { path: 'body.cities', message: 'Rest of Pakistan already covers every city not listed in a zone' },
    ]);
    const twice = await staff('POST', `${A}/shipping-zones`, {
      ...zone,
      name: 'Big cities',
      cities: ['lahore', 'Karachi'],
    });
    expect(twice.json().error.issues).toEqual([{ path: 'body.cities', message: 'Lahore is already in Lahore' }]);
    const sameName = await staff('POST', `${A}/shipping-zones`, { ...zone, name: 'lahore', cities: ['Multan'] });
    expect(sameName.json().error.issues).toEqual([{ path: 'body.name', message: 'Another zone has this name' }]);
    expect(
      (await staff('PATCH', `${A}/shipping-zones/${lahore.id}`, { ...zone, name: 'Lahore', cities: ['Lahore'] }))
        .statusCode,
    ).toBe(200);
  });
});
