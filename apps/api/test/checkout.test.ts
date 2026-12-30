import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { CheckoutQuote, CustomerOrder, PlacedOrder } from '@rp/shared/checkout';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { enrolledStaff, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';
import { Writable } from 'node:stream';

const db = createPrismaClient(inject('databaseUrl'));
const logs: string[] = [];
const logStream = new Writable({ write: (chunk, _e, done) => (logs.push(String(chunk)), done()) });
const app: FastifyInstance = buildApp({ db, logLevel: 'info', logStream, auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

let stocked: { id: string }; // 3 copies, Rs 1,550, 400 g
let onOrder: { id: string }; // none in stock, ordered in, Rs 1,000, no weight recorded
let hidden: { id: string };
let soldOut: { id: string }; // kept in stock, none left
let checkouts = 0;

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  const category = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  const author = await db.contributor.create({ data: { slug: 'carol-dweck', name: 'Carol Dweck' } });
  const work = await db.work.create({
    data: {
      slug: 'mindset',
      title: 'Mindset',
      originalLanguage: 'en',
      categories: { create: { categoryId: category.id, isPrimary: true } },
      contributors: { create: { contributorId: author.id, role: 'AUTHOR', position: 0 } },
    },
  });
  const edition = (data: object) =>
    db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: 'Mindset',
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa: 155_000,
        ...data,
      },
    });
  stocked = await edition({ stockQty: 3, weightGrams: 400, isDefault: true, isbn13: '9780345472328' });
  onOrder = await edition({ format: 'HARDCOVER', pricePaisa: 100_000, supply: 'ON_ORDER', etaDays: 14 });
  hidden = await edition({ stockQty: 9, isActive: false, titleAsPrinted: 'Unpublished draft' });
  soldOut = await edition({ format: 'BOX_SET', stockQty: 0 });
  await db.shippingZone.createMany({
    data: [
      {
        name: 'Lahore',
        cities: ['Lahore'],
        firstKgPaisa: 15_000,
        extraKgPaisa: 5_000,
        freeOverPaisa: 300_000,
        etaMinDays: 1,
        etaMaxDays: 2,
      },
      {
        name: 'Rest of Pakistan',
        cities: [],
        firstKgPaisa: 30_000,
        extraKgPaisa: 12_000,
        codAllowed: false,
        etaMinDays: 3,
        etaMaxDays: 6,
        sortOrder: 1,
      },
    ],
  });
});

const quote = async (items: { editionId: string; quantity: number }[], city?: string) => {
  const res = await app.inject({ method: 'POST', url: '/api/v1/checkout/quote', payload: { items, city } });
  expect(res.statusCode).toBe(200);
  return res.json() as CheckoutQuote;
};
const order = (items: { editionId: string; quantity: number }[], over: object = {}, remoteAddress = '10.2.0.1') =>
  app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    payload: {
      checkoutId: `0190f1e6-7b5c-7cc0-8000-${String(++checkouts).padStart(12, '0')}`,
      items,
      customerName: 'Hamza Ali',
      phone: '0300 1234567',
      city: 'Lahore',
      area: 'Gulberg III',
      line1: 'House 12, Street 4',
      paymentMethod: 'COD',
      ...over,
    },
    remoteAddress,
  });

describe('the checkout quote', () => {
  it('prices the cart now, before a city is chosen, and lists the cities with their own fees', async () => {
    const q = await quote([{ editionId: stocked.id, quantity: 2 }]);
    expect(q).toMatchObject({
      subtotalPaisa: 310_000,
      delivery: null,
      totalPaisa: 310_000,
      problems: [],
      cities: ['Lahore'],
      freeOverPaisa: 300_000,
    });
    expect(q.lines[0]).toMatchObject({
      slug: 'mindset',
      title: 'Mindset',
      authors: ['Carol Dweck'],
      unitPricePaisa: 155_000,
      wasPaisa: null,
      quantity: 2,
      maxQuantity: 3,
      problem: null,
      availability: { state: 'in_stock', canBuy: true },
    });
  });

  it('adds delivery by weight once the city is known, free over the zone’s threshold', async () => {
    // 400 g + 500 g (no weight recorded): one kilo. Rs 2,550 is under the free-delivery threshold.
    const q = await quote(
      [
        { editionId: stocked.id, quantity: 1 },
        { editionId: onOrder.id, quantity: 1 },
      ],
      'lahore',
    );
    expect(q).toMatchObject({
      subtotalPaisa: 255_000,
      delivery: {
        city: 'Lahore',
        feePaisa: 15_000,
        freeOverPaisa: 300_000,
        codAllowed: true,
        etaMinDays: 1,
        etaMaxDays: 2,
      },
      totalPaisa: 270_000,
    });
    expect(q.lines[1]).toMatchObject({ maxQuantity: null, availability: { state: 'on_order', etaDays: 14 } });
    const free = await quote([{ editionId: stocked.id, quantity: 2 }], 'Lahore');
    expect(free.delivery?.feePaisa).toBe(0);
  });

  it('caps an out-of-print edition at the copies left: it can’t be ordered in', async () => {
    await db.edition.update({ where: { id: soldOut.id }, data: { supply: 'OUT_OF_PRINT', stockQty: 2 } });
    const q = await quote([{ editionId: soldOut.id, quantity: 5 }]);
    expect(q.lines[0]).toMatchObject({ maxQuantity: 2, problem: 'Only 2 left', problemCode: 'TOO_MANY' });
  });

  it('uses the sale price', async () => {
    await db.edition.update({ where: { id: stocked.id }, data: { salePricePaisa: 120_000 } });
    const q = await quote([{ editionId: stocked.id, quantity: 1 }]);
    expect(q.lines[0]).toMatchObject({ unitPricePaisa: 120_000, wasPaisa: 155_000 });
  });

  it('says which lines can’t be ordered as they are, and leaves them out of the totals', async () => {
    const q = await quote(
      [
        { editionId: stocked.id, quantity: 5 },
        { editionId: soldOut.id, quantity: 1 },
        { editionId: hidden.id, quantity: 1 },
        { editionId: onOrder.id, quantity: 1 },
      ],
      'Sukkur',
    );
    expect(q.lines.map((l) => [l.editionId, l.problem, l.problemCode])).toEqual([
      [stocked.id, 'Only 3 left', 'TOO_MANY'],
      [soldOut.id, 'Out of stock', 'OUT_OF_STOCK'],
      [onOrder.id, null, null],
    ]);
    // Books the shop doesn't sell are named by id only, for the cart to drop: nothing about them is shown.
    expect(q.removed).toEqual([hidden.id]);
    expect(JSON.stringify(q)).not.toContain('Unpublished draft');
    expect(q.subtotalPaisa).toBe(100_000);
    // Cash on delivery not being available is the order's concern (bank transfer may be chosen), not the quote's.
    expect(q.problems).toEqual(['Some books in your cart can’t be ordered as they are.']);
    expect(q.delivery?.codAllowed).toBe(false);
  });
});

describe('placing an order', () => {
  it('takes cash on delivery: saves the order with today’s prices, holds the stock, and returns its secret link', async () => {
    const res = await order([
      { editionId: stocked.id, quantity: 2 },
      { editionId: onOrder.id, quantity: 1 },
    ]);
    expect(res.statusCode).toBe(201);
    const placed = res.json() as PlacedOrder;
    expect(placed.number).toBeGreaterThanOrEqual(10_001);
    expect(placed.token).toMatch(/^[A-Za-z0-9_-]{32}$/);

    const saved = await db.order.findUniqueOrThrow({
      where: { number: placed.number },
      include: { items: { orderBy: { unitPricePaisa: 'desc' } }, events: true },
    });
    expect(saved).toMatchObject({
      status: 'PENDING_CONFIRMATION',
      paymentMethod: 'COD',
      phone: '+923001234567',
      customerName: 'Hamza Ali',
      shipCity: 'Lahore',
      subtotalPaisa: 410_000,
      shippingPaisa: 0,
      totalPaisa: 410_000,
    });
    expect(saved.accessTokenHash).not.toContain(placed.token);
    expect(
      saved.items.map((i) => [
        i.title,
        i.formatLabel,
        i.isbn13,
        i.quantity,
        i.unitPricePaisa,
        i.lineTotalPaisa,
        i.stockTaken,
      ]),
    ).toEqual([
      ['Mindset', 'Paperback, English', '9780345472328', 2, 155_000, 310_000, 2],
      ['Mindset', 'Hardcover, English', null, 1, 100_000, 100_000, 0],
    ]);
    expect(saved.events.map((e) => e.type)).toEqual(['placed']);
    expect((await db.edition.findUniqueOrThrow({ where: { id: stocked.id } })).stockQty).toBe(1);
    expect((await db.edition.findUniqueOrThrow({ where: { id: onOrder.id } })).stockQty).toBe(0);
  });

  it('shows the order only with its secret link, with the phone masked', async () => {
    const placed = (await order([{ editionId: stocked.id, quantity: 1 }])).json() as PlacedOrder;
    const res = await app.inject({ url: `/api/v1/orders/${placed.number}?token=${placed.token}` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json() as CustomerOrder).toMatchObject({
      number: placed.number,
      status: 'PENDING_CONFIRMATION',
      phone: '0300 •••• 567',
      address: { city: 'Lahore', area: 'Gulberg III', line1: 'House 12, Street 4', landmark: null },
      items: [
        {
          title: 'Mindset',
          formatLabel: 'Paperback, English',
          quantity: 1,
          unitPricePaisa: 155_000,
          // What its cover is drawn from.
          cover: { slug: expect.stringMatching(/^mindset/), title: 'Mindset', titleUr: null, coverPath: null },
        },
      ],
      shippingPaisa: 15_000,
      totalPaisa: 170_000,
    });
    const wrong = await app.inject({ url: `/api/v1/orders/${placed.number}?token=${'x'.repeat(32)}` });
    expect(wrong.statusCode).toBe(404);
    expect((await app.inject({ url: `/api/v1/orders/${placed.number}` })).statusCode).toBe(400);
  });

  it('places one order for a checkout submitted twice', async () => {
    const items = [{ editionId: stocked.id, quantity: 1 }];
    const checkoutId = '0190f1e6-7b5c-7cc0-8000-00000000beef';
    const first = (await order(items, { checkoutId })).json() as PlacedOrder;
    const again = await order(items, { checkoutId });
    expect(again.statusCode).toBe(200);
    expect((again.json() as PlacedOrder).number).toBe(first.number);
    expect(await db.order.count()).toBe(1);
    expect((await db.edition.findUniqueOrThrow({ where: { id: stocked.id } })).stockQty).toBe(2);
    const link = again.json() as PlacedOrder;
    expect((await app.inject({ url: `/api/v1/orders/${link.number}?token=${link.token}` })).statusCode).toBe(200);
  });

  it('records the copies taken from stock for a book ordered in, so a cancelled order puts back exactly those', async () => {
    await db.edition.update({ where: { id: onOrder.id }, data: { stockQty: 2 } });
    const placed = (await order([{ editionId: onOrder.id, quantity: 5 }])).json() as PlacedOrder;
    const item = await db.orderItem.findFirstOrThrow({ where: { order: { number: placed.number } } });
    expect(item).toMatchObject({ quantity: 5, stockTaken: 2 });
    expect((await db.edition.findUniqueOrThrow({ where: { id: onOrder.id } })).stockQty).toBe(0);
  });

  it('never refuses a book ordered in because another order took the copies on the shelf', async () => {
    await db.edition.update({ where: { id: onOrder.id }, data: { stockQty: 1 } });
    const results = await Promise.all([
      order([{ editionId: onOrder.id, quantity: 1 }]),
      order([{ editionId: onOrder.id, quantity: 1 }], { phone: '0321 7654321' }),
    ]);
    expect(results.map((r) => r.statusCode)).toEqual([201, 201]);
    const taken = await db.orderItem.findMany({ select: { stockTaken: true } });
    expect(taken.map((t) => t.stockTaken).sort()).toEqual([0, 1]);
    expect((await db.edition.findUniqueOrThrow({ where: { id: onOrder.id } })).stockQty).toBe(0);
  });

  it('gives the same working link however many times one checkout is sent', async () => {
    const checkoutId = '0190f1e6-7b5c-7cc0-8000-00000000f00d';
    const items = [{ editionId: stocked.id, quantity: 1 }];
    const [a, b] = await Promise.all([order(items, { checkoutId }), order(items, { checkoutId })]);
    const tokens = [a, b].map((r) => (r.json() as PlacedOrder).token);
    expect(tokens[0]).toBe(tokens[1]);
    const number = (a.json() as PlacedOrder).number;
    expect((await app.inject({ url: `/api/v1/orders/${number}?token=${tokens[0]}` })).statusCode).toBe(200);
  });

  it('refuses a checkout sent again with a different cart, rather than returning the old order', async () => {
    const checkoutId = '0190f1e6-7b5c-7cc0-8000-00000000d00d';
    await order([{ editionId: stocked.id, quantity: 1 }], { checkoutId });
    const changed = await order([{ editionId: stocked.id, quantity: 2 }], { checkoutId });
    expect(changed.statusCode).toBe(409);
    expect(changed.json()).toMatchObject({ error: { code: 'CHECKOUT_USED' } });
    expect(await db.order.count()).toBe(1);
  });

  it('sells the last copies once when two orders race for them', async () => {
    const results = await Promise.all([
      order([{ editionId: stocked.id, quantity: 2 }]),
      order([{ editionId: stocked.id, quantity: 2 }], { phone: '0321 7654321' }),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const refused = results.find((r) => r.statusCode === 409)!;
    expect(refused.json()).toMatchObject({ error: { code: 'CART_CHANGED' } });
    expect((await db.edition.findUniqueOrThrow({ where: { id: stocked.id } })).stockQty).toBe(1);
    expect(await db.order.count()).toBe(1);
  });

  it('refuses a cart that can’t be ordered as it is, saving nothing', async () => {
    const res = await order([{ editionId: soldOut.id, quantity: 1 }]);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: { code: 'CART_CHANGED', message: 'Some books in your cart can’t be ordered as they are.' },
    });
    const sukkur = await order([{ editionId: stocked.id, quantity: 1 }], { city: 'Sukkur' });
    expect(sukkur.json()).toMatchObject({
      // No bank account here, so bank transfer isn't suggested.
      error: { message: 'Cash on delivery isn’t available in Sukkur yet.' },
    });
    expect(await db.order.count()).toBe(0);
  });

  it('says which details are wrong', async () => {
    const res = await order([{ editionId: stocked.id, quantity: 1 }], { phone: '042 1234567', area: '' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.issues).toEqual([
      { path: 'body.phone', message: 'Enter a mobile number, like 0300 1234567' },
      { path: 'body.area', message: 'Enter your area' },
    ]);
  });

  it('places one order when the same checkout arrives twice at the same moment', async () => {
    const checkoutId = '0190f1e6-7b5c-7cc0-8000-00000000cafe';
    const items = [{ editionId: stocked.id, quantity: 1 }];
    const [a, b] = await Promise.all([order(items, { checkoutId }), order(items, { checkoutId })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 201]);
    expect(a.json().number).toBe(b.json().number);
    expect(await db.order.count()).toBe(1);
    expect((await db.edition.findUniqueOrThrow({ where: { id: stocked.id } })).stockQty).toBe(2);
  });

  it('refuses an order whose total isn’t the one the customer was shown', async () => {
    const res = await order([{ editionId: stocked.id, quantity: 1 }], { expectedTotalPaisa: 155_000 });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: { code: 'CART_CHANGED', message: 'The total is now Rs 1,700. Check it, then place the order again.' },
    });
    expect((await order([{ editionId: stocked.id, quantity: 1 }], { expectedTotalPaisa: 170_000 })).statusCode).toBe(
      201,
    );
  });

  it('keeps the order link’s secret out of the API’s logs', async () => {
    const placed = (await order([{ editionId: stocked.id, quantity: 1 }])).json() as PlacedOrder;
    logs.length = 0;
    await app.inject({ url: `/api/v1/orders/${placed.number}?token=${placed.token}` });
    expect(logs.join('')).toContain(`/api/v1/orders/${placed.number}`);
    expect(logs.join('')).not.toContain(placed.token);
  });

  it('works the same for a signed-in customer or staff member, and their session shows no one else’s order', async () => {
    await db.edition.update({ where: { id: stocked.id }, data: { stockQty: 50 } });
    const staff = await enrolledStaff(app, db);
    const shopper = await signedUpCustomer(app);
    const placed = (await order([{ editionId: stocked.id, quantity: 1 }])).json() as PlacedOrder;
    for (const who of [staff, shopper]) {
      expect(
        (await who('POST', '/api/v1/checkout/quote', { items: [{ editionId: stocked.id, quantity: 1 }] })).statusCode,
      ).toBe(200);
      expect((await who('GET', `/api/v1/orders/${placed.number}?token=${'x'.repeat(32)}`)).statusCode).toBe(404);
    }
  });

  it('takes at most 30 orders an hour from one address (mobile networks share addresses), whatever numbers they give', async () => {
    await db.edition.update({ where: { id: stocked.id }, data: { stockQty: 50 } });
    for (let i = 0; i < 30; i++) {
      const res = await order(
        [{ editionId: stocked.id, quantity: 1 }],
        { phone: `0300 00000${String(i).padStart(2, '0')}` },
        '10.9.9.9',
      );
      expect(res.statusCode).toBe(201);
    }
    const thirtyFirst = await order([{ editionId: stocked.id, quantity: 1 }], { phone: '0300 0000099' }, '10.9.9.9');
    expect(thirtyFirst.statusCode).toBe(429);
    expect(
      (await order([{ editionId: stocked.id, quantity: 1 }], { phone: '0300 0000098' }, '10.9.9.8')).statusCode,
    ).toBe(201);
  });

  it('takes at most 5 orders an hour from one phone number (fake orders are the risk with cash on delivery)', async () => {
    await db.edition.update({ where: { id: stocked.id }, data: { stockQty: 50 } });
    for (let i = 0; i < 5; i++) expect((await order([{ editionId: stocked.id, quantity: 1 }])).statusCode).toBe(201);
    const sixth = await order([{ editionId: stocked.id, quantity: 1 }]);
    expect(sixth.statusCode).toBe(429);
    expect(sixth.json()).toMatchObject({ error: { code: 'TOO_MANY_ORDERS' } });
  });
});

describe('cash on delivery after parcels came back', () => {
  /** Orders from the number whose parcels the courier brought back, as staff mark them. */
  const returnedParcels = async (count: number, phone: string) => {
    for (let i = 0; i < count; i++) {
      const res = await order([{ editionId: onOrder.id, quantity: 1 }], { phone });
      expect(res.statusCode).toBe(201);
      await db.order.update({
        where: { number: (res.json() as PlacedOrder).number },
        data: { status: 'CANCELLED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' },
      });
    }
  };

  it('takes it after one returned parcel; after two, the number pays first and nothing is saved', async () => {
    await returnedParcels(1, '0300 1234567');
    expect((await order([{ editionId: stocked.id, quantity: 1 }])).statusCode).toBe(201);
    // However the number is written.
    await returnedParcels(1, '+92 300 1234567');
    const orders = await db.order.count();

    const res = await order([{ editionId: stocked.id, quantity: 1 }]);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: {
        code: 'PREPAY_REQUIRED',
        // No bank account here, so bank transfer isn't suggested.
        message:
          'Cash on delivery isn’t available for this number, as earlier parcels to it came back to us. Message us on WhatsApp and we’ll help.',
      },
    });
    expect(await db.order.count()).toBe(orders);
    expect((await db.edition.findUniqueOrThrow({ where: { id: stocked.id } })).stockQty).toBe(2);
    // Another number still pays on delivery.
    expect((await order([{ editionId: stocked.id, quantity: 1 }], { phone: '0300 7654321' })).statusCode).toBe(201);
  });

  it('takes a bank transfer from that number, and suggests it', async () => {
    await returnedParcels(2, '0300 1234567');
    await db.bankAccount.create({
      data: { accountTitle: 'Readers Planet', bankName: 'Meezan Bank', accountNumber: '0123 4567 8901' },
    });
    expect((await order([{ editionId: stocked.id, quantity: 1 }])).json()).toMatchObject({
      error: {
        code: 'PREPAY_REQUIRED',
        message:
          'Cash on delivery isn’t available for this number, as earlier parcels to it came back to us. Pay by bank transfer instead.',
      },
    });
    const paid = await order([{ editionId: stocked.id, quantity: 1 }], { paymentMethod: 'BANK_TRANSFER' });
    expect(paid.statusCode).toBe(201);
  });

  it('doesn’t say whose parcels came back to a request that fails for another reason', async () => {
    await returnedParcels(2, '0300 1234567');
    // A wrong total stops any order, so it can't be used to ask about a number without placing one.
    const probe = await order([{ editionId: stocked.id, quantity: 1 }], { expectedTotalPaisa: 1 });
    expect(probe.json()).toMatchObject({ error: { code: 'CART_CHANGED' } });
    expect(
      (await order([{ editionId: stocked.id, quantity: 1 }], { expectedTotalPaisa: 170_000 })).json(),
    ).toMatchObject({ error: { code: 'PREPAY_REQUIRED' } });
  });

  it('follows staff: a number they put on prepay pays first, a lifted one pays on delivery until another parcel comes back', async () => {
    await db.prepayRule.create({
      data: { phone: '+923007654321', prepayOnly: true, refusedWhenSet: 0, setAt: new Date() },
    });
    expect((await order([{ editionId: stocked.id, quantity: 1 }], { phone: '0300 7654321' })).json()).toMatchObject({
      error: {
        code: 'PREPAY_REQUIRED',
        // No parcels came back: nothing is said about them.
        message: 'Cash on delivery isn’t available for this number. Message us on WhatsApp and we’ll help.',
      },
    });

    await returnedParcels(2, '0300 1234567');
    await db.prepayRule.create({
      data: { phone: '+923001234567', prepayOnly: false, refusedWhenSet: 2, setAt: new Date() },
    });
    expect((await order([{ editionId: stocked.id, quantity: 1 }])).statusCode).toBe(201);
    await returnedParcels(1, '0300 1234567');
    expect((await order([{ editionId: stocked.id, quantity: 1 }])).json()).toMatchObject({
      error: { code: 'PREPAY_REQUIRED' },
    });
  });

  it('counts parcels that came back, not orders cancelled before they shipped', async () => {
    for (let i = 0; i < 2; i++) {
      const placed = (await order([{ editionId: onOrder.id, quantity: 1 }])).json() as PlacedOrder;
      await db.order.update({ where: { number: placed.number }, data: { status: 'CANCELLED' } });
    }
    expect((await order([{ editionId: stocked.id, quantity: 1 }])).statusCode).toBe(201);
  });
});

describe('gift wrap', () => {
  const items = () => [{ editionId: stocked.id, quantity: 1 }];
  const quoteWith = async (extra: object) => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/checkout/quote',
      payload: { items: items(), city: 'Lahore', ...extra },
    });
    expect(res.statusCode).toBe(200);
    return res.json() as CheckoutQuote;
  };
  // Rs 1,550 of books and Rs 150 to deliver 400 g to Lahore: Rs 1,700 before gift wrap.
  const BEFORE = 170_000;

  it('isn’t offered until staff set a fee; then the fee goes in the total when asked for, and no code takes it off', async () => {
    const unset = await quoteWith({ giftWrap: true });
    expect(unset.giftWrap).toBeNull();
    expect(unset.totalPaisa).toBe(BEFORE);

    await db.storeSettings.create({ data: { giftWrapPaisa: 20_000 } });
    const offered = await quoteWith({});
    expect(offered.giftWrap).toEqual({ feePaisa: 20_000, chosen: false });
    expect(offered.totalPaisa).toBe(BEFORE);
    const asked = await quoteWith({ giftWrap: true });
    expect(asked.giftWrap).toEqual({ feePaisa: 20_000, chosen: true });
    expect(asked.totalPaisa).toBe(BEFORE + 20_000);

    // 10% off the books (Rs 155), and nothing off the wrapping.
    await db.coupon.create({ data: { code: 'TEN', kind: 'PERCENT', percentOff: 10 } });
    const discounted = await quoteWith({ giftWrap: true, code: 'TEN' });
    expect(discounted.code).toMatchObject({ discountPaisa: 15_500, problem: null });
    expect(discounted.totalPaisa).toBe(BEFORE + 20_000 - 15_500);
  });

  it('is saved with the order (asked for, its fee and the total with it) and shown to the customer and to staff', async () => {
    await db.storeSettings.create({ data: { giftWrapPaisa: 20_000 } });
    const res = await order(items(), { giftWrap: true, expectedTotalPaisa: BEFORE + 20_000 });
    expect(res.statusCode).toBe(201);
    const placed = res.json() as PlacedOrder;
    const saved = await db.order.findUniqueOrThrow({ where: { number: placed.number }, include: { events: true } });
    expect(saved).toMatchObject({
      giftWrap: true,
      giftWrapPaisa: 20_000,
      subtotalPaisa: 155_000,
      shippingPaisa: 15_000,
      totalPaisa: BEFORE + 20_000,
    });
    expect(saved.events[0]!.message).toBe('Order placed: cash on delivery · gift wrap');

    const page = await app.inject({ url: `/api/v1/orders/${placed.number}?token=${placed.token}` });
    expect(page.json()).toMatchObject({ giftWrap: true, giftWrapPaisa: 20_000, totalPaisa: BEFORE + 20_000 });
    const staff = await enrolledStaff(app, db);
    const detail = (await staff('GET', `/api/v1/admin/orders/${saved.id}`)).json();
    expect(detail).toMatchObject({ giftWrap: true, giftWrapPaisa: 20_000, totalPaisa: BEFORE + 20_000 });
    const list = (await staff('GET', '/api/v1/admin/orders?view=all')).json();
    expect(list.items[0]).toMatchObject({ number: placed.number, giftWrap: true });
  });

  it('can be free (a fee of 0): asked for, nothing charged; and orders without it carry none', async () => {
    await db.storeSettings.create({ data: { giftWrapPaisa: 0 } });
    const free = (await order(items(), { giftWrap: true })).json() as PlacedOrder;
    expect(await db.order.findUniqueOrThrow({ where: { number: free.number } })).toMatchObject({
      giftWrap: true,
      giftWrapPaisa: 0,
      totalPaisa: BEFORE,
    });
    const plain = (await order(items(), {}, '10.2.0.2')).json() as PlacedOrder;
    expect(await db.order.findUniqueOrThrow({ where: { number: plain.number } })).toMatchObject({
      giftWrap: false,
      giftWrapPaisa: 0,
      totalPaisa: BEFORE,
    });
  });

  it('refuses an order asking for gift wrap the shop doesn’t offer now, saving nothing', async () => {
    const res = await order(items(), { giftWrap: true });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: { code: 'CART_CHANGED', message: 'Gift wrap isn’t offered now. Place the order without it.' },
    });
    expect(await db.order.count()).toBe(0);
    expect((await db.edition.findUniqueOrThrow({ where: { id: stocked.id } })).stockQty).toBe(3);
  });

  it('refuses an order whose gift wrap fee changed after the customer saw the total', async () => {
    await db.storeSettings.create({ data: { giftWrapPaisa: 20_000 } });
    const shown = (await quoteWith({ giftWrap: true })).totalPaisa;
    await db.storeSettings.update({ where: { id: 1 }, data: { giftWrapPaisa: 25_000 } });
    const res = await order(items(), { giftWrap: true, expectedTotalPaisa: shown });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.message).toBe('The total is now Rs 1,950. Check it, then place the order again.');
  });

  it('makes a checkout sent again with gift wrap changed a different order, not the first one again', async () => {
    await db.storeSettings.create({ data: { giftWrapPaisa: 20_000 } });
    const checkoutId = '0190f1e6-7b5c-7cc0-8000-00000000ffff';
    expect((await order(items(), { checkoutId })).statusCode).toBe(201);
    const again = await order(items(), { checkoutId, giftWrap: true });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: { code: 'CHECKOUT_USED' } });
    expect(await db.order.count()).toBe(1);
  });
});
