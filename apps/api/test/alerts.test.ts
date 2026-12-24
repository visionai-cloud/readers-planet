import { createPrismaClient } from '@rp/db';
import type { AccountAlert, AdminAlerts } from '@rp/shared/alerts';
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

const MINE = '/api/v1/account/alerts';
const A = '/api/v1/admin/alerts';

let editions: Awaited<ReturnType<typeof loadCatalogFixtures>>['editions'];
let staff: Browser;
let ayesha: Browser;

beforeEach(async () => {
  ({ editions } = await loadCatalogFixtures(db));
  app.categoryCache.invalidate();
  // Atomic Habits' default edition, out of stock and sold at Rs 1,095 (Rs 1,460 before its sale).
  await db.edition.update({ where: { id: editions.e1.id }, data: { stockQty: 0 } });
  staff = await enrolledStaff(app, db);
  ayesha = await signedUpCustomer(app);
});

const set = (who: Browser, body: object) => who('POST', MINE, body);
const admin = async () => (await staff('GET', A)).json() as AdminAlerts;

describe("a customer's alerts", () => {
  it('are set for a book out of stock, a lower price or an author, by email without a phone number', async () => {
    const back = await set(ayesha, { kind: 'BACK_IN_STOCK', editionId: editions.e1.id });
    expect(back.statusCode).toBe(201);
    expect(back.json()).toEqual({
      id: expect.any(String),
      kind: 'BACK_IN_STOCK',
      channel: 'EMAIL',
      book: {
        slug: 'atomic-habits',
        title: 'Atomic Habits',
        edition: { id: editions.e1.id, format: 'PAPERBACK', languageCode: 'en' },
      },
      author: null,
      belowPaisa: null,
      createdAt: expect.any(String),
      notifiedAt: null,
    } satisfies AccountAlert);
    // The price as it is today, sale included.
    expect((await set(ayesha, { kind: 'PRICE_DROP', editionId: editions.e1.id })).json()).toMatchObject({
      kind: 'PRICE_DROP',
      belowPaisa: 109_500,
    });
    expect((await set(ayesha, { kind: 'NEW_BOOKS', authorSlug: 'james-clear' })).json()).toMatchObject({
      kind: 'NEW_BOOKS',
      book: null,
      author: { slug: 'james-clear', name: 'James Clear' },
    });
    // Asking twice is one alert.
    await set(ayesha, { kind: 'BACK_IN_STOCK', editionId: editions.e1.id });
    const { alerts } = (await ayesha('GET', MINE)).json() as { alerts: AccountAlert[] };
    expect(alerts.map((a) => a.kind)).toEqual(['NEW_BOOKS', 'PRICE_DROP', 'BACK_IN_STOCK']);
  });

  it('come by WhatsApp when the account has a mobile number', async () => {
    expect((await ayesha('PATCH', '/api/v1/account', { name: 'Ayesha Khan', phone: '0300 1234567' })).statusCode).toBe(
      200,
    );
    expect((await set(ayesha, { kind: 'BACK_IN_STOCK', editionId: editions.e1.id })).json()).toMatchObject({
      channel: 'WHATSAPP',
    });
  });

  it("are refused for a book in stock (order it instead), and for books or authors the store doesn't show", async () => {
    await db.edition.update({ where: { id: editions.e1.id }, data: { stockQty: 4 } });
    const inStock = await set(ayesha, { kind: 'BACK_IN_STOCK', editionId: editions.e1.id });
    expect(inStock.statusCode).toBe(409);
    expect(inStock.json()).toMatchObject({
      error: { code: 'IN_STOCK', message: 'It’s in stock now: you can order it.' },
    });
    await db.work.update({ where: { slug: 'atomic-habits' }, data: { isActive: false } });
    expect((await set(ayesha, { kind: 'PRICE_DROP', editionId: editions.e1.id })).statusCode).toBe(404);
    expect((await set(ayesha, { kind: 'NEW_BOOKS', authorSlug: 'nobody-at-all' })).statusCode).toBe(404);
    expect((await set(ayesha, { kind: 'NEW_BOOKS', editionId: editions.e1.id })).statusCode).toBe(400);
  });

  it('are stopped by their owner only', async () => {
    const { id } = (await set(ayesha, { kind: 'BACK_IN_STOCK', editionId: editions.e1.id })).json() as AccountAlert;
    const other = await signedUpCustomer(app);
    expect((await other('DELETE', `${MINE}/${id}`)).statusCode).toBe(404);
    expect((await ayesha('DELETE', `${MINE}/${id}`)).statusCode).toBe(204);
    expect(((await ayesha('GET', MINE)).json() as { alerts: AccountAlert[] }).alerts).toEqual([]);
  });
});

describe("the admin's alerts to send", () => {
  it('list a book back in stock with each customer waiting, until staff mark them told', async () => {
    await set(ayesha, { kind: 'BACK_IN_STOCK', editionId: editions.e1.id });
    expect(await admin()).toEqual({ groups: [], due: 0, waiting: 1 });

    await db.edition.update({ where: { id: editions.e1.id }, data: { stockQty: 6 } });
    const due = await admin();
    expect(due).toMatchObject({ due: 1, waiting: 0 });
    expect(due.groups[0]).toMatchObject({
      kind: 'BACK_IN_STOCK',
      book: { slug: 'atomic-habits', title: 'Atomic Habits', pricePaisa: 109_500 },
      recipients: [
        { name: 'Ayesha Khan', channel: 'EMAIL', email: expect.stringMatching(/@example\.test$/), phone: null },
      ],
    });
    expect((await staff('GET', '/api/v1/admin/counts')).json()).toMatchObject({ alertsDue: 1 });

    const told = await staff('POST', `${A}/notified`, { ids: [due.groups[0]!.recipients[0]!.alertId] });
    expect(told.json()).toEqual({ notified: 1 });
    expect(await admin()).toEqual({ groups: [], due: 0, waiting: 0 });
    expect(((await ayesha('GET', MINE)).json() as { alerts: AccountAlert[] }).alerts[0]!.notifiedAt).toEqual(
      expect.any(String),
    );
  });

  it('list a lower price, and new books by an author followed, only those after the last time they were told', async () => {
    await set(ayesha, { kind: 'PRICE_DROP', editionId: editions.e1.id });
    await set(ayesha, { kind: 'NEW_BOOKS', authorSlug: 'james-clear' });
    expect((await admin()).due).toBe(0);

    await db.edition.update({ where: { id: editions.e1.id }, data: { salePricePaisa: 99_500 } });
    // A new book by James Clear, on the store.
    const author = await db.contributor.findUniqueOrThrow({ where: { slug: 'james-clear' } });
    const category = await db.category.findFirstOrThrow({ where: { isActive: true } });
    await db.work.create({
      data: {
        slug: 'clear-thinking',
        title: 'Clear Thinking',
        originalLanguage: 'en',
        categories: { create: { categoryId: category.id, isPrimary: true } },
        contributors: { create: { contributorId: author.id, role: 'AUTHOR' } },
        editions: {
          create: {
            titleAsPrinted: 'Clear Thinking',
            languageCode: 'en',
            format: 'PAPERBACK',
            pricePaisa: 90_000,
            isDefault: true,
          },
        },
      },
    });
    const plan = await admin();
    expect(plan.groups.map((g) => g.kind).sort()).toEqual(['NEW_BOOKS', 'PRICE_DROP']);
    const follow = plan.groups.find((g) => g.kind === 'NEW_BOOKS')!;
    expect(follow.recipients[0]!.newBooks).toEqual([{ slug: 'clear-thinking', title: 'Clear Thinking' }]);

    await staff('POST', `${A}/notified`, { ids: plan.groups.flatMap((g) => g.recipients.map((r) => r.alertId)) });
    // Following goes on: nothing new now, so it waits for the next book.
    expect(await admin()).toEqual({ groups: [], due: 0, waiting: 1 });
  });
});

describe('access', () => {
  const ID = '0190f1e6-7b5c-7cc0-8000-000000000001';
  const customerRoutes: [Parameters<Browser>[0], string, object?][] = [
    ['GET', MINE],
    ['POST', MINE, { kind: 'NEW_BOOKS', authorSlug: 'james-clear' }],
    ['DELETE', `${MINE}/${ID}`],
  ];
  const staffRoutes: [Parameters<Browser>[0], string, object?][] = [
    ['GET', A],
    ['POST', `${A}/notified`, { ids: [ID] }],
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
    expect((await ayesha(method, url, body)).statusCode).toBe(401);
  });
});
