import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { CheckoutQuote, CustomerOrder, PlacedOrder } from '@rp/shared/checkout';
import type { AdminCoupon, AdminCouponList } from '@rp/shared/coupons';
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
let fiction: { id: string };
let exam: { id: string };
let novel: { id: string }; // fiction, Rs 1,500, 20 in stock
let guide: { id: string }; // exam (a subcategory: exam/mdcat), Rs 1,000, 20 in stock
let checkouts = 0;
let addresses = 0;

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  checkouts = 0;
  fiction = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  exam = await db.category.create({ data: { slug: 'exam', path: 'exam', depth: 0, name: 'Exam and academic' } });
  const mdcat = await db.category.create({
    data: { slug: 'mdcat', path: 'exam/mdcat', depth: 1, name: 'MDCAT', parentId: exam.id },
  });
  const book = async (slug: string, categoryId: string, pricePaisa: number) => {
    const work = await db.work.create({
      data: { slug, title: slug, originalLanguage: 'en', categories: { create: { categoryId, isPrimary: true } } },
    });
    return db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: slug,
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa,
        stockQty: 20,
        weightGrams: 400,
        isDefault: true,
      },
    });
  };
  novel = await book('a-novel', fiction.id, 150_000);
  guide = await book('an-mdcat-guide', mdcat.id, 100_000);
  await db.shippingZone.create({
    data: {
      name: 'Lahore',
      cities: ['Lahore'],
      firstKgPaisa: 15_000,
      extraKgPaisa: 5_000,
      freeOverPaisa: 500_000,
      etaMinDays: 1,
      etaMaxDays: 2,
    },
  });
  staff = await enrolledStaff(app, db);
});

const coupon = (over: object = {}) => ({
  code: 'save10',
  kind: 'PERCENT',
  percentOff: 10,
  amountOffPaisa: null,
  minOrderPaisa: 0,
  categoryId: null,
  startsOn: null,
  endsOn: null,
  usageLimit: null,
  perCustomerLimit: null,
  isActive: true,
  ...over,
});
const create = async (over: object = {}) => {
  const res = await staff('POST', `${A}/coupons`, coupon(over));
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as AdminCoupon;
};
const items = (n = 1) => [
  { editionId: novel.id, quantity: n },
  { editionId: guide.id, quantity: 1 },
];
const quote = async (body: object, remoteAddress = '10.4.0.1') => {
  const res = await app.inject({ method: 'POST', url: '/api/v1/checkout/quote', payload: body, remoteAddress });
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as CheckoutQuote;
};
const order = (over: object = {}, { address, checkoutId }: { address?: string; checkoutId?: string } = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    payload: {
      checkoutId: checkoutId ?? `0190f1e6-7b5c-7cc0-8000-${String(++checkouts).padStart(12, '0')}`,
      items: items(),
      customerName: 'Hamza Ali',
      phone: '0300 1234567',
      city: 'Lahore',
      area: 'Gulberg III',
      line1: 'House 12, Street 4',
      paymentMethod: 'COD',
      ...over,
    },
    remoteAddress: address ?? `10.5.0.${++addresses}`,
  });

describe('the admin’s discount codes', () => {
  it('are for staff only', async () => {
    const made = await create();
    const routes: [string, string, object?][] = [
      ['GET', `${A}/coupons`],
      ['POST', `${A}/coupons`, coupon({ code: 'OTHER' })],
      ['PATCH', `${A}/coupons/${made.id}`, coupon()],
      ['DELETE', `${A}/coupons/${made.id}`],
    ];
    const shopper = await signedUpCustomer(app);
    for (const [method, url, body] of routes) {
      const m = method as 'GET' | 'POST' | 'PATCH' | 'DELETE';
      expect([url, (await browserFor(app)(m, url, body)).statusCode]).toEqual([url, 401]);
      expect([url, (await shopper(m, url, body)).statusCode]).toEqual([url, 401]);
    }
    expect(await db.coupon.count()).toBe(1);
  });

  it('are set up, listed with their uses and state, changed, and switched off', async () => {
    const made = await create({ code: 'exam 20', percentOff: 20, categoryId: exam.id, endsOn: '2099-01-31' });
    expect(made).toMatchObject({
      code: 'EXAM20',
      offer: '20% off Exam and academic books',
      category: { id: exam.id, name: 'Exam and academic' },
      endsOn: '2099-01-31',
      used: 0,
      status: 'active',
    });
    // Works to the end of its last day, in Pakistan.
    expect((await db.coupon.findUniqueOrThrow({ where: { id: made.id } })).endsAt?.toISOString()).toBe(
      '2099-01-31T19:00:00.000Z',
    );
    await create({ code: 'LATER', startsOn: '2099-06-01' });

    const changed = await staff('PATCH', `${A}/coupons/${made.id}`, coupon({ code: 'EXAM20', isActive: false }));
    expect(changed.json()).toMatchObject({ status: 'disabled', category: null, offer: '10% off' });
    const list = (await staff('GET', `${A}/coupons`)).json() as AdminCouponList;
    expect(list.items.map((c) => [c.code, c.status])).toEqual([
      ['LATER', 'scheduled'],
      ['EXAM20', 'disabled'],
    ]);
  });

  it('says what is wrong, on the field', async () => {
    const missing = await staff('POST', `${A}/coupons`, coupon({ percentOff: null }));
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.issues).toEqual([
      { path: 'body.percentOff', message: 'Enter the percentage off, 1 to 100' },
    ]);
    await create();
    const taken = await staff('POST', `${A}/coupons`, coupon({ code: 'Save10' }));
    expect(taken.statusCode).toBe(409);
    expect(taken.json().error.issues).toEqual([{ path: 'body.code', message: 'Another discount code is called that' }]);
    const noCategory = await staff(
      'POST',
      `${A}/coupons`,
      coupon({ code: 'NOWHERE', categoryId: '00000000-0000-4000-8000-000000000000' }),
    );
    expect(noCategory.statusCode).toBe(400);
  });

  it('keeps a used code’s name, so its orders still show the code their customers typed', async () => {
    const made = await create();
    expect((await order({ code: 'SAVE10' })).statusCode).toBe(201);
    const renamed = await staff('PATCH', `${A}/coupons/${made.id}`, coupon({ code: 'SAVE20' }));
    expect(renamed.statusCode).toBe(409);
    expect(renamed.json().error.issues).toEqual([
      { path: 'body.code', message: 'Orders show this code by its name: keep it, or create a new code' },
    ]);
    // Anything else about it can change.
    expect((await staff('PATCH', `${A}/coupons/${made.id}`, coupon({ percentOff: 15 }))).json()).toMatchObject({
      offer: '15% off',
    });
  });

  it('says a code has orders even when they were all cancelled (it can’t be removed then)', async () => {
    const made = await create();
    expect((await order({ code: 'SAVE10' })).statusCode).toBe(201);
    await db.order.updateMany({ data: { status: 'CANCELLED' } });
    const listed = ((await staff('GET', `${A}/coupons`)).json() as AdminCouponList).items[0]!;
    expect(listed).toMatchObject({ used: 0, hasOrders: true });
    expect((await staff('DELETE', `${A}/coupons/${made.id}`)).statusCode).toBe(409);
  });

  it('won’t remove a code an order is being placed with: the order’s lock holds the delete back', async () => {
    const made = await create();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    // An order holds the code (as checkout does) and is saved with it while the delete comes in.
    const ordering = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Coupon" WHERE id = ${made.id}::uuid FOR UPDATE`;
      locked();
      await held;
      await tx.order.create({
        data: {
          customerName: 'Racing',
          phone: '+923009990001',
          shipCity: 'Lahore',
          shipArea: 'Gulberg',
          shipLine1: 'House 1',
          paymentMethod: 'COD',
          subtotalPaisa: 100_000,
          shippingPaisa: 0,
          discountPaisa: 10_000,
          totalPaisa: 90_000,
          couponId: made.id,
        },
      });
    });
    await isLocked;
    const removing = staff('DELETE', `${A}/coupons/${made.id}`);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await ordering;
    const res = await removing;
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'COUPON_USED' } });
  });

  it('deletes a code no order used; one that was used is switched off instead', async () => {
    const unused = await create({ code: 'UNUSED' });
    expect((await staff('DELETE', `${A}/coupons/${unused.id}`)).statusCode).toBe(204);
    const used = await create();
    expect((await order({ code: 'SAVE10' })).statusCode).toBe(201);
    const refused = await staff('DELETE', `${A}/coupons/${used.id}`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: { code: 'COUPON_USED' } });
    expect(((await staff('GET', `${A}/coupons`)).json() as AdminCouponList).items[0]!.used).toBe(1);
  });
});

describe('a code in the cart', () => {
  it('takes a percentage off the books, in whole rupees, and the total says so', async () => {
    await create();
    // Rs 1,500 + Rs 1,000 = Rs 2,500; 10% is Rs 250.
    const q = await quote({ items: items(), code: 'save10' });
    expect(q.code).toEqual({ code: 'SAVE10', kind: 'PERCENT', offer: '10% off', discountPaisa: 25_000, problem: null });
    expect(q.totalPaisa).toBe(225_000);
    expect(q).not.toHaveProperty('couponId');
    const withCity = await quote({ items: items(), code: 'SAVE10', city: 'Lahore' });
    expect(withCity.totalPaisa).toBe(250_000 + withCity.delivery!.feePaisa - 25_000);
  });

  it('takes a fixed amount off, and the delivery fee once the city is known', async () => {
    await create({ code: 'RS300', kind: 'FIXED', percentOff: null, amountOffPaisa: 30_000 });
    expect((await quote({ items: items(), code: 'RS300' })).code?.discountPaisa).toBe(30_000);
    await create({ code: 'FREESHIP', kind: 'FREE_DELIVERY', percentOff: null });
    expect((await quote({ items: items(), code: 'FREESHIP' })).code).toMatchObject({ discountPaisa: 0, problem: null });
    const lahore = await quote({ items: items(), code: 'FREESHIP', city: 'Lahore' });
    expect(lahore.code?.discountPaisa).toBe(lahore.delivery!.feePaisa);
    expect(lahore.totalPaisa).toBe(250_000);
    // Free over Rs 5,000 already: nothing to take off.
    expect((await quote({ items: items(4), code: 'FREESHIP', city: 'Lahore' })).code?.problem).toBe(
      'Delivery is already free on this order.',
    );
  });

  it('covers only its category’s books, those below it included', async () => {
    await create({ code: 'EXAM20', percentOff: 20, categoryId: exam.id });
    // 20% of the MDCAT guide's Rs 1,000 only.
    expect((await quote({ items: items(), code: 'EXAM20' })).code?.discountPaisa).toBe(20_000);
    expect((await quote({ items: [{ editionId: novel.id, quantity: 1 }], code: 'EXAM20' })).code).toMatchObject({
      discountPaisa: 0,
      problem: 'That code is for Exam and academic books, and none are in your cart.',
    });
  });

  it('says why a code doesn’t apply, taking nothing off', async () => {
    await create({ code: 'BIG', minOrderPaisa: 300_000 });
    await create({ code: 'OFF', isActive: false });
    await create({ code: 'SOON', startsOn: '2099-06-01' });
    await db.coupon.create({
      data: { code: 'OVER', kind: 'PERCENT', percentOff: 10, endsAt: new Date('2026-01-01T00:00:00+05:00') },
    });
    const problem = async (code: string) => (await quote({ items: items(), code })).code;
    expect(await problem('BIG')).toMatchObject({
      discountPaisa: 0,
      problem: 'That code is for orders of Rs 3,000 or more: add Rs 500 more.',
    });
    // Switched off reads like a code the shop doesn't have.
    expect(await problem('OFF')).toEqual({
      code: 'OFF',
      kind: null,
      offer: '',
      discountPaisa: 0,
      problem: 'That code isn’t valid. Check it and try again.',
    });
    expect((await problem('NOSUCH'))?.problem).toBe('That code isn’t valid. Check it and try again.');
    expect((await problem('SOON'))?.problem).toBe('That code starts on 1 Jun 2099.');
    expect((await problem('OVER'))?.problem).toBe('That code has ended.');
    expect((await quote({ items: items(), code: 'BIG' })).totalPaisa).toBe(250_000);
  });

  it('pauses code checks from an address after 30 codes the shop doesn’t have, without counting real ones', async () => {
    await create();
    for (let i = 0; i < 30; i++) {
      expect((await quote({ items: items(), code: `GUESS${i}` }, '10.6.0.1')).code?.problem).toBe(
        'That code isn’t valid. Check it and try again.',
      );
    }
    for (let i = 0; i < 5; i++) await quote({ items: items(), code: 'SAVE10' }, '10.6.0.1');
    // The 31st guess: even a real code isn't checked from here now.
    expect((await quote({ items: items(), code: 'GUESS30' }, '10.6.0.1')).code?.problem).toMatch(/^Too many codes/);
    expect((await quote({ items: items(), code: 'SAVE10' }, '10.6.0.1')).code).toMatchObject({
      discountPaisa: 0,
      problem: expect.stringMatching(/^Too many codes/),
    });
    // Another address is unaffected.
    expect((await quote({ items: items(), code: 'SAVE10' }, '10.6.0.2')).code?.discountPaisa).toBe(25_000);
  });
});

describe('a code on an order', () => {
  it('is saved with the order: its discount, the total, the timeline, and the customer’s page', async () => {
    const made = await create();
    // Books Rs 2,500, delivery Rs 150 (800 g), less Rs 250: the total the shopper was shown.
    const res = await order({ code: 'save10', expectedTotalPaisa: 250_000 + 15_000 - 25_000 });
    expect(res.statusCode, res.body).toBe(201);
    const { number, token } = res.json() as PlacedOrder;
    const saved = await db.order.findUniqueOrThrow({ where: { number }, include: { events: true } });
    expect(saved).toMatchObject({ couponId: made.id, subtotalPaisa: 250_000, discountPaisa: 25_000 });
    expect(saved.totalPaisa).toBe(saved.subtotalPaisa + saved.shippingPaisa - 25_000);
    expect(saved.events[0]!.message).toBe('Order placed: cash on delivery · SAVE10, Rs 250 off');
    const page = await app.inject({ url: `/api/v1/orders/${number}?token=${token}` });
    expect(page.json() as CustomerOrder).toMatchObject({ discountPaisa: 25_000, discountCode: 'SAVE10' });
    const forStaff = await staff('GET', `${A}/orders/${saved.id}`);
    expect(forStaff.json()).toMatchObject({ discountPaisa: 25_000, discountCode: 'SAVE10' });
  });

  it('is refused, saying why, when it no longer applies, and nothing is saved', async () => {
    await create({ minOrderPaisa: 300_000 });
    const res = await order({ code: 'SAVE10' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: { code: 'CART_CHANGED', message: 'That code is for orders of Rs 3,000 or more: add Rs 500 more.' },
    });
    expect(await db.order.count()).toBe(0);
  });

  it('counts uses per phone number, and a cancelled order gives its use back', async () => {
    await create({ perCustomerLimit: 1 });
    expect((await order({ code: 'SAVE10' })).statusCode).toBe(201);
    const again = await order({ code: 'SAVE10' });
    expect(again.json()).toMatchObject({
      error: { message: 'This phone number has already used that code as many times as it can.' },
    });
    expect((await order({ code: 'SAVE10', phone: '0300 7654321' })).statusCode).toBe(201);
    // Cancelled: that number may use it again.
    await db.order.updateMany({ where: { phone: '+923001234567' }, data: { status: 'CANCELLED' } });
    expect((await order({ code: 'SAVE10' })).statusCode).toBe(201);
  });

  it('doesn’t tell a request made to fail whether a number used the code; those refusals count as tries', async () => {
    await create({ perCustomerLimit: 1 });
    expect((await order({ code: 'SAVE10' })).statusCode).toBe(201);
    // A wrong total stops any order first: nothing said about this number's uses.
    expect((await order({ code: 'SAVE10', expectedTotalPaisa: 1 })).json()).toMatchObject({
      error: { message: expect.stringMatching(/^The total is now/) },
    });
    // The real refusal counts towards the address's tries: 30 of them, and codes pause there.
    for (let i = 0; i < 30; i++) {
      expect((await order({ code: 'SAVE10' }, { address: '10.7.0.1' })).statusCode).toBe(409);
    }
    const paused = await order({ code: 'SAVE10', phone: '0300 7654321' }, { address: '10.7.0.1' });
    expect(paused.statusCode).toBe(429);
  });

  it('answers a checkout sent again with its order, whatever the codes tried from its address meanwhile', async () => {
    await create();
    const checkoutId = '0190f1e6-7b5c-7cc0-8000-00000000c0de';
    expect((await order({ code: 'SAVE10' }, { address: '10.7.0.2', checkoutId })).statusCode).toBe(201);
    for (let i = 0; i < 31; i++) await quote({ items: items(), code: `GUESS${i}` }, '10.7.0.2');
    expect((await order({ code: 'SAVE10' }, { address: '10.7.0.2', checkoutId })).statusCode).toBe(200);
  });

  it('asks nothing of an order the code makes free: nothing to pay or collect', async () => {
    await create({ code: 'FREEBOOKS', percentOff: 100 });
    await db.bankAccount.create({
      data: { accountTitle: 'Readers Planet', bankName: 'Meezan Bank', accountNumber: '0123 4567 8901' },
    });
    // Rs 7,000 of books: delivery is free over Rs 5,000, and the code takes the books off.
    const res = await order({ code: 'FREEBOOKS', items: items(4), paymentMethod: 'BANK_TRANSFER' });
    expect(res.statusCode, res.body).toBe(201);
    const saved = await db.order.findUniqueOrThrow({ where: { number: (res.json() as PlacedOrder).number } });
    expect(saved).toMatchObject({ totalPaisa: 0, paymentMethod: 'COD', payBy: null, discountPaisa: 700_000 });
  });

  it('takes its last use once when two orders race for it', async () => {
    await create({ usageLimit: 1 });
    const [a, b] = await Promise.all([
      order({ code: 'SAVE10', phone: '0300 1110001' }),
      order({ code: 'SAVE10', phone: '0300 2220002' }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    expect([a, b].find((r) => r.statusCode === 409)!.json()).toMatchObject({
      error: { message: 'That code has been used as many times as it can be.' },
    });
    expect(await db.order.count({ where: { couponId: { not: null } } })).toBe(1);
  });
});
