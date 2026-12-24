import { createPrismaClient } from '@rp/db';
import type { AccountOrderSummary } from '@rp/shared/account';
import type { AdminReviewList, MyReview, ReviewEligibility, WorkReviews } from '@rp/shared/reviews';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadCatalogFixtures } from './catalog-fixtures';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const SLUG = 'atomic-habits';
const MINE = `/api/v1/account/reviews/${SLUG}`;
const STORE = `/api/v1/works/${SLUG}/reviews`;
const A = '/api/v1/admin/reviews';

let editions: Awaited<ReturnType<typeof loadCatalogFixtures>>['editions'];
let staff: Browser;
let phones = 0;

beforeEach(async () => {
  ({ editions } = await loadCatalogFixtures(db));
  app.categoryCache.invalidate();
  // What an order needs: copies, a weight for delivery, and a zone that delivers everywhere.
  await db.edition.update({ where: { id: editions.e1.id }, data: { stockQty: 50, weightGrams: 300 } });
  await db.shippingZone.create({
    data: { name: 'Everywhere', cities: [], firstKgPaisa: 20_000, extraKgPaisa: 5_000, etaMinDays: 2, etaMaxDays: 4 },
  });
  staff = await enrolledStaff(app, db);
});

/** An order placed by `who` for Atomic Habits (Lahore), then, unless `arrived` is false, delivered. */
async function buy(who: Browser, { arrived = true, city = 'Lahore' } = {}) {
  const res = await who('POST', '/api/v1/orders', {
    checkoutId: crypto.randomUUID(),
    items: [{ editionId: editions.e1.id, quantity: 1 }],
    customerName: 'Ayesha Khan',
    phone: `0300${String(1_000_000 + ++phones)}`,
    city,
    area: 'Model Town',
    line1: 'House 1',
    paymentMethod: 'COD',
  });
  expect(res.statusCode).toBe(201);
  const { number } = res.json() as { number: number };
  if (arrived) {
    await db.order.update({ where: { number }, data: { status: 'COMPLETED', fulfilmentStatus: 'DELIVERED' } });
  }
  return number;
}

const store = async (query = '') => (await app.inject({ url: `${STORE}${query}` })).json() as WorkReviews;
const write = (who: Browser, body: object) => who('PUT', MINE, body);
const pendingId = async () => ((await staff('GET', A)).json() as AdminReviewList).items[0]!.id;

describe('writing a review', () => {
  it('is for a customer the book reached: it waits for staff, then shows with their first name, city and edition', async () => {
    const ayesha = await signedUpCustomer(app);
    await buy(ayesha, { city: 'Multan' });
    expect((await ayesha('GET', MINE)).json()).toEqual({
      work: { slug: SLUG, title: 'Atomic Habits' },
      problem: null,
      review: null,
    } satisfies ReviewEligibility);

    const res = await write(ayesha, { rating: 5, title: ' Practical ', body: 'Short chapters, clear examples.' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      rating: 5,
      title: 'Practical',
      status: 'PENDING',
      reply: null,
    } satisfies Partial<MyReview>);
    // Not on the store until staff publish it.
    expect((await store()).summary).toEqual({ count: 0, average: null, stars: [0, 0, 0, 0, 0] });

    expect((await staff('POST', `${A}/${await pendingId()}/publish`)).json()).toMatchObject({ status: 'PUBLISHED' });
    const page = await store();
    expect(page.summary).toEqual({ count: 1, average: 5, stars: [1, 0, 0, 0, 0] });
    expect(page.items).toEqual([
      {
        id: expect.any(String),
        rating: 5,
        title: 'Practical',
        body: 'Short chapters, clear examples.',
        name: 'Ayesha',
        city: 'Multan',
        edition: { format: 'PAPERBACK', languageCode: 'en' },
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        reply: null,
      },
    ]);
    // Never the full name, the phone, or the order.
    expect(JSON.stringify(page)).not.toMatch(/Khan|0300|RP-/);
  });

  it("is refused for a book they didn't buy, or one that hasn't reached them yet", async () => {
    const nobody = await signedUpCustomer(app);
    expect((await nobody('GET', MINE)).json()).toMatchObject({ problem: 'NOT_BOUGHT' });
    const denied = await write(nobody, { rating: 4 });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toMatchObject({
      error: {
        code: 'NOT_A_BUYER',
        message: 'Only customers who bought this book can review it, once it has reached them.',
      },
    });

    const waiting = await signedUpCustomer(app);
    await buy(waiting, { arrived: false });
    expect((await waiting('GET', MINE)).json()).toMatchObject({ problem: 'NOT_DELIVERED' });
    expect((await write(waiting, { rating: 4 })).statusCode).toBe(403);
    expect(await db.review.count()).toBe(0);
  });

  it('is one per book: an edit replaces it, goes back to be checked, and the reply to the old words goes', async () => {
    const ayesha = await signedUpCustomer(app);
    await buy(ayesha);
    await write(ayesha, { rating: 2, body: 'Cover was creased.' });
    const id = await pendingId();
    await staff('POST', `${A}/${id}/publish`);
    await staff('PUT', `${A}/${id}/reply`, { reply: 'Sorry: we have sent a new copy.' });
    expect((await store()).items[0]!.reply).toBe('Sorry: we have sent a new copy.');

    const edited = await write(ayesha, { rating: 4, body: 'The new copy is perfect.' });
    expect(edited.json()).toMatchObject({ rating: 4, status: 'PENDING', reply: null });
    expect(await db.review.count()).toBe(1);
    expect((await store()).summary.count).toBe(0);
    expect(((await ayesha('GET', '/api/v1/account/reviews')).json() as { reviews: MyReview[] }).reviews).toEqual([
      expect.objectContaining({ work: { slug: SLUG, title: 'Atomic Habits' }, rating: 4, status: 'PENDING' }),
    ]);
  });

  it('says what is wrong with the stars or words', async () => {
    const ayesha = await signedUpCustomer(app);
    await buy(ayesha);
    for (const body of [{ rating: 0 }, { rating: 6 }, { rating: 5, title: 'x'.repeat(101) }, { rating: 5, extra: 1 }]) {
      expect((await write(ayesha, body)).statusCode).toBe(400);
    }
  });
});

describe("the store's reviews of a book", () => {
  /** `ratings.length` reviews, published, from as many customers, oldest first. */
  async function published(ratings: number[]) {
    const order = await db.order.findFirstOrThrow({ select: { id: true } });
    for (const [i, rating] of ratings.entries()) {
      const user = await db.user.create({ data: { email: `reader-${i}@example.test`, name: `Reader ${i}` } });
      await db.review.create({
        data: {
          workId: editions.e1.workId,
          userId: user.id,
          orderId: order.id,
          editionId: editions.e1.id,
          rating,
          status: 'PUBLISHED',
          createdAt: new Date(Date.UTC(2026, 11, 1 + i)),
        },
      });
    }
  }

  it('are sorted newest, highest or lowest first, 10 a page, with the stars counted over all of them', async () => {
    await buy(await signedUpCustomer(app));
    await published([5, 1, 4, 3, 5, 2, 5, 4, 3, 5, 1, 4]);
    const newest = await store();
    expect(newest).toMatchObject({ sort: 'newest', page: 1, pageCount: 2 });
    expect(newest.summary).toEqual({ count: 12, average: 3.5, stars: [4, 3, 2, 1, 2] });
    expect(newest.items.map((r) => r.rating)).toEqual([4, 1, 5, 3, 4, 5, 2, 5, 3, 4]);
    expect((await store('?page=2')).items.map((r) => r.rating)).toEqual([1, 5]);
    expect((await store('?sort=highest')).items.slice(0, 4).map((r) => r.rating)).toEqual([5, 5, 5, 5]);
    expect((await store('?sort=lowest')).items.slice(0, 3).map((r) => r.rating)).toEqual([1, 1, 2]);
    expect((await app.inject({ url: `${STORE}?sort=helpful` })).statusCode).toBe(400);
  });

  it('are only for a book the store shows: hidden and unknown books are 404', async () => {
    await db.work.update({ where: { slug: SLUG }, data: { isActive: false } });
    expect((await app.inject({ url: STORE })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/works/no-such-book/reviews' })).statusCode).toBe(404);
  });
});

describe("the admin's reviews", () => {
  it('lists those waiting, low ratings without a reply, published and rejected, with how many each has', async () => {
    const [low, good, spam] = [await signedUpCustomer(app), await signedUpCustomer(app), await signedUpCustomer(app)];
    for (const who of [low, good, spam]) await buy(who);
    await write(low, { rating: 1, body: 'Arrived damaged.' });
    await write(good, { rating: 5 });
    await write(spam, { rating: 5, body: 'Visit my shop' });

    const waiting = (await staff('GET', A)).json() as AdminReviewList;
    expect(waiting.counts).toEqual({ pending: 3, low: 0, published: 0, rejected: 0 });
    // The one waiting longest first, with the order it came from.
    expect(waiting.items.map((r) => r.rating)).toEqual([1, 5, 5]);
    expect(waiting.items[0]).toMatchObject({
      status: 'PENDING',
      work: { slug: SLUG, title: 'Atomic Habits' },
      customer: { name: 'Ayesha Khan', city: 'Lahore' },
      order: { id: expect.any(String), number: expect.any(Number) },
    });
    const [lowId, goodId, spamId] = waiting.items.map((r) => r.id);
    await staff('POST', `${A}/${lowId}/publish`);
    await staff('POST', `${A}/${goodId}/publish`);
    await staff('POST', `${A}/${spamId}/reject`);

    const lowList = (await staff('GET', `${A}?view=low`)).json() as AdminReviewList;
    expect(lowList.counts).toEqual({ pending: 0, low: 1, published: 2, rejected: 1 });
    expect(lowList.items.map((r) => r.id)).toEqual([lowId]);
    // A reply takes it off the low ratings list; a blank reply takes the reply away.
    await staff('PUT', `${A}/${lowId}/reply`, { reply: 'Sorry: a new copy is on its way.' });
    expect(((await staff('GET', `${A}?view=low`)).json() as AdminReviewList).counts.low).toBe(0);
    expect((await staff('PUT', `${A}/${lowId}/reply`, { reply: ' ' })).json()).toMatchObject({ reply: null });
    expect(((await staff('GET', `${A}?view=rejected`)).json() as AdminReviewList).items.map((r) => r.id)).toEqual([
      spamId,
    ]);
    expect((await store()).summary.count).toBe(2);
    expect((await staff('GET', '/api/v1/admin/counts')).json()).toMatchObject({ reviewsToCheck: 0 });
  });

  it("answers 404 for a review that doesn't exist", async () => {
    const id = '0190f1e6-7b5c-7cc0-8000-000000000001';
    expect((await staff('POST', `${A}/${id}/publish`)).statusCode).toBe(404);
    expect((await staff('PUT', `${A}/${id}/reply`, { reply: 'x' })).statusCode).toBe(404);
  });
});

describe("the account's orders", () => {
  it("give each book's address, for Write a review", async () => {
    const ayesha = await signedUpCustomer(app);
    await buy(ayesha);
    const { orders } = (await ayesha('GET', '/api/v1/account/orders')).json() as { orders: AccountOrderSummary[] };
    expect(orders[0]!.items).toEqual([expect.objectContaining({ title: 'Atomic Habits', workSlug: SLUG })]);
  });
});

describe('access', () => {
  const ID = '0190f1e6-7b5c-7cc0-8000-000000000001';
  const customerRoutes: [Parameters<Browser>[0], string, object?][] = [
    ['GET', '/api/v1/account/reviews'],
    ['GET', MINE],
    ['PUT', MINE, { rating: 5 }],
  ];
  const staffRoutes: [Parameters<Browser>[0], string, object?][] = [
    ['GET', A],
    ['POST', `${A}/${ID}/publish`],
    ['POST', `${A}/${ID}/reject`],
    ['PUT', `${A}/${ID}/reply`, { reply: 'x' }],
  ];

  it.each(customerRoutes)(
    '%s %s is for a signed-in customer (401 without one, and for staff)',
    async (method, url, body) => {
      expect((await browserFor(app)(method, url, body)).statusCode).toBe(401);
      expect((await staff(method, url, body)).statusCode).toBe(401);
    },
  );

  it.each(staffRoutes)('%s %s is for staff (401 without a session, and for a customer)', async (method, url, body) => {
    expect((await browserFor(app)(method, url, body)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))(method, url, body)).statusCode).toBe(401);
  });
});
