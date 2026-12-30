import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { CustomerOrder, PlacedOrder, TrackedOrder } from '@rp/shared/checkout';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { enrolledStaff, type Browser } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

let staff: Browser;
let placed: PlacedOrder;
let orderId: string;
let ip = 0;

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  const category = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  const work = await db.work.create({
    data: {
      slug: 'mindset',
      title: 'Mindset',
      originalLanguage: 'en',
      categories: { create: { categoryId: category.id, isPrimary: true } },
    },
  });
  const edition = await db.edition.create({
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
    data: {
      name: 'Lahore',
      cities: ['Lahore'],
      firstKgPaisa: 15_000,
      extraKgPaisa: 5_000,
      etaMinDays: 1,
      etaMaxDays: 2,
    },
  });
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/orders',
    payload: {
      checkoutId: '0190f1e6-7b5c-7cc0-8000-000000000001',
      items: [{ editionId: edition.id, quantity: 1 }],
      customerName: 'Hamza Ali',
      phone: '0300 1234567',
      city: 'Lahore',
      area: 'Gulberg III',
      line1: 'House 12, Street 4',
      paymentMethod: 'COD',
    },
  });
  placed = res.json() as PlacedOrder;
  orderId = (await db.order.findUniqueOrThrow({ where: { number: placed.number } })).id;
  staff = await enrolledStaff(app, db);
});

const track = (number: string, phone: string) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/orders/track',
    payload: { number, phone },
    remoteAddress: `10.4.0.${++ip % 250}`,
  });

describe('tracking an order', () => {
  it('finds it by its number and the phone it was placed with, in any form, showing only what tracking needs', async () => {
    for (const [number, phone] of [
      [`RP-${placed.number}`, '0300 1234567'],
      [String(placed.number), '+92 300 1234567'],
      [`rp ${placed.number}`, '03001234567'],
    ] as const) {
      const res = await track(number, phone);
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.json() as TrackedOrder).toEqual({
        number: placed.number,
        status: 'PENDING_CONFIRMATION',
        firstName: 'Hamza',
        city: 'Lahore',
        area: 'Gulberg III',
        paymentMethod: 'COD',
        paymentStatus: 'UNPAID',
        items: [
          {
            title: 'Mindset',
            formatLabel: 'Paperback, English',
            quantity: 1,
            cover: { slug: expect.stringMatching(/^mindset/), title: 'Mindset', titleUr: null, coverPath: null },
          },
        ],
        totalPaisa: 115_000,
        progress: {
          placedAt: expect.any(String),
          payBy: null,
          notPaidInTime: false,
          confirmedAt: null,
          shippedAt: null,
          deliveredAt: null,
          cancelledAt: null,
          returned: false,
          courier: null,
          trackingNo: null,
        },
      });
    }
    // Nothing a stranger with a guessed number could use: no street, no surname, no phone.
    const body = (await track(String(placed.number), '0300 1234567')).body;
    expect(body).not.toContain('House 12');
    expect(body).not.toContain('Ali');
    expect(body).not.toContain('1234567');
  });

  it('follows the order as staff move it: confirmed, with the courier (and its tracking number), delivered', async () => {
    await staff('POST', `/api/v1/admin/orders/${orderId}/confirm`, {});
    await staff('POST', `/api/v1/admin/orders/${orderId}/ship`, { courier: 'TCS', trackingNo: '7712345' });
    const progress = ((await track(String(placed.number), '0300 1234567')).json() as TrackedOrder).progress;
    expect(progress).toMatchObject({ courier: 'TCS', trackingNo: '7712345', deliveredAt: null });
    expect(progress.confirmedAt).not.toBeNull();
    expect(progress.shippedAt).not.toBeNull();

    await staff('POST', `/api/v1/admin/orders/${orderId}/deliver`, {});
    const tracked = (await track(String(placed.number), '0300 1234567')).json() as TrackedOrder;
    expect(tracked.status).toBe('COMPLETED');
    expect(tracked.progress.deliveredAt).not.toBeNull();

    // The order page from the checkout link shows the same progress.
    const page = (
      await app.inject({ url: `/api/v1/orders/${placed.number}?token=${placed.token}` })
    ).json() as CustomerOrder;
    expect(page.progress).toEqual(tracked.progress);
  });

  it('shows a cancelled order as cancelled', async () => {
    await staff('POST', `/api/v1/admin/orders/${orderId}/cancel`, { reason: 'Customer asked' });
    const tracked = (await track(String(placed.number), '0300 1234567')).json() as TrackedOrder;
    expect(tracked.status).toBe('CANCELLED');
    expect(tracked.progress.cancelledAt).not.toBeNull();
  });

  it('answers the same for a wrong number or a wrong phone, and says what to check', async () => {
    for (const [number, phone] of [
      [String(placed.number + 1), '0300 1234567'],
      [String(placed.number), '0300 7654321'],
    ]) {
      const res = await track(number!, phone!);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'No order matches that number and phone. Check both against your order confirmation.',
        },
      });
    }
    const bad = await track('abc', 'not a phone');
    expect(bad.statusCode).toBe(400);
    // Longer than any order number: a field error, not "no order matches".
    const huge = await track('RP-99999999999', '0300 1234567');
    expect(huge.statusCode).toBe(400);
    expect(huge.json().error.issues).toEqual([
      { path: 'body.number', message: 'Enter the order number, like RP-10532' },
    ]);
  });

  it('slows down guessing from one address, even when the guesses are sent together', async () => {
    const guesses = Array.from({ length: 40 }, (_, n) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/orders/track',
        // A different phone each time, so only the address limit applies.
        payload: { number: String(20_000 + n), phone: `0311 00000${String(n).padStart(2, '0')}` },
        remoteAddress: '10.5.5.5',
      }),
    );
    const codes = (await Promise.all(guesses)).map((r) => r.statusCode);
    expect(codes.filter((c) => c === 404)).toHaveLength(30);
    expect(codes.filter((c) => c === 429)).toHaveLength(10);
    // Another address is unaffected.
    expect((await track(String(placed.number), '0300 1234567')).statusCode).toBe(200);
  });

  it('never counts a correct lookup, so customers sharing an address aren’t locked out by each other', async () => {
    for (let i = 0; i < 40; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/orders/track',
        payload: { number: String(placed.number), phone: '0300 1234567' },
        remoteAddress: '10.6.6.6',
      });
      expect(res.statusCode).toBe(200);
    }
  });

  it('never lets strangers lock an order’s owner out: misses on an order number from many addresses', async () => {
    for (let i = 0; i < 20; i++)
      expect((await track(String(placed.number), `0300 00000${String(i).padStart(2, '0')}`)).statusCode).toBe(404);
    expect((await track(String(placed.number), '0300 1234567')).statusCode).toBe(200);
  });

  it('stops scanning order numbers with one phone after 10 misses, from any address', async () => {
    for (let i = 0; i < 10; i++) expect((await track(String(30_000 + i), '0321 7654321')).statusCode).toBe(404);
    const blocked = await track(String(30_100), '0321 7654321');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({ error: { code: 'TOO_MANY_ATTEMPTS' } });
  });

  it('keeps its counts in the database: a restart (or a second API process) doesn’t reset them', async () => {
    const from = (target: FastifyInstance, n: number) =>
      target.inject({
        method: 'POST',
        url: '/api/v1/orders/track',
        payload: { number: String(40_000 + n), phone: `0333 00000${String(n % 100).padStart(2, '0')}` },
        remoteAddress: '10.7.7.7',
      });
    for (let i = 0; i < 30; i++) expect((await from(app, i)).statusCode).toBe(404);
    const restarted = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
    expect((await from(restarted, 31)).statusCode).toBe(429);
    await restarted.close();
  });

  it('works the same for a signed-in customer or staff member', async () => {
    const res = await staff('POST', '/api/v1/orders/track', { number: String(placed.number), phone: '0300 1234567' });
    expect(res.statusCode).toBe(200);
    const wrong = await staff('POST', '/api/v1/orders/track', { number: String(placed.number), phone: '0321 7654321' });
    expect(wrong.statusCode).toBe(404);
  });
});
