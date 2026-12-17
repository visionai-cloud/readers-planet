import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AdminDashboard, AdminOrder, AdminOrderList, AdminZone } from '@rp/shared/admin-orders';
import type { PlacedOrder } from '@rp/shared/checkout';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { createUserWithPassword } from '../src/staff';
import { browserFor, enrolledStaff, PASSWORD, type Browser } from './session';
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
      ['POST', `${A}/orders/${order.id}/notes`, { message: 'x' }],
      ['GET', `${A}/shipping-zones`],
      ['POST', `${A}/shipping-zones`, {}],
      ['PATCH', `${A}/shipping-zones/${zone}`, {}],
      ['DELETE', `${A}/shipping-zones/${zone}`],
    ];
    await createUserWithPassword(db, {
      email: 'shopper@example.test',
      name: 'S',
      password: PASSWORD,
      role: 'CUSTOMER',
    });
    const shopper = browserFor(app);
    await shopper('POST', '/api/auth/sign-in/email', { email: 'shopper@example.test', password: PASSWORD });
    for (const [method, url, body] of routes) {
      const m = method as 'GET' | 'POST' | 'PATCH' | 'DELETE';
      expect([url, (await browserFor(app)(m, url, body)).statusCode]).toEqual([url, 401]);
      expect([url, (await shopper(m, url, body)).statusCode]).toEqual([url, 403]);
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
    expect(d).toMatchObject({ fulfilmentStatus: 'SHIPPED', actions: ['deliver'] });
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
