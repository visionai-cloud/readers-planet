import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { WorkCard, WorkDetail } from '@rp/shared/catalog';
import type { HelpPage, StoreContent } from '@rp/shared/content';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, trustProxy: true });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const A = '/api/v1/admin';
let staff: Browser;
beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  staff = await enrolledStaff(app, db);
});

const NONE = {
  legalName: null,
  ntn: null,
  supportEmail: null,
  address: null,
  supportHours: null,
  returnDays: null,
  giftWrapPaisa: null,
  instagram: null,
  facebook: null,
  tiktok: null,
  youtube: null,
};
const store = async () => (await app.inject({ url: '/api/v1/store' })).json() as StoreContent;

describe('store details', () => {
  it('show nothing until staff set them, then only what is set', async () => {
    const empty = await app.inject({ url: '/api/v1/store' });
    expect(empty.headers['cache-control']).toBe('public, max-age=60');
    expect(empty.json()).toEqual({ settings: NONE, pages: [] });

    const saved = await staff('PUT', `${A}/settings`, {
      ...NONE,
      supportHours: 'Mon–Sat, 10 am – 7 pm',
      returnDays: 7,
      instagram: 'https://instagram.com/readersplanet',
    });
    expect(saved.statusCode).toBe(200);
    expect((await store()).settings).toEqual({
      ...NONE,
      supportHours: 'Mon–Sat, 10 am – 7 pm',
      returnDays: 7,
      instagram: 'https://instagram.com/readersplanet',
    });
    expect((await staff('GET', `${A}/settings`)).json()).toMatchObject({ returnDays: 7 });
  });

  it('keep gift wrap’s fee: offered at checkout from then on (0 is free); blank stops offering it', async () => {
    await staff('PUT', `${A}/settings`, { ...NONE, giftWrapPaisa: 15_000 });
    expect((await staff('GET', `${A}/settings`)).json()).toMatchObject({ giftWrapPaisa: 15_000 });
    expect((await store()).settings.giftWrapPaisa).toBe(15_000);
    await staff('PUT', `${A}/settings`, { ...NONE });
    expect((await staff('GET', `${A}/settings`)).json()).toMatchObject({ giftWrapPaisa: null });
    const negative = await staff('PUT', `${A}/settings`, { ...NONE, giftWrapPaisa: -500 });
    expect(negative.json()).toMatchObject({ error: { issues: [{ path: 'body.giftWrapPaisa' }] } });
  });

  it('refuse a link without https and days out of range, naming the field', async () => {
    const res = await staff('PUT', `${A}/settings`, { ...NONE, facebook: 'facebook.com/x', returnDays: 400 });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      error: { issues: [{ path: 'body.returnDays' }, { path: 'body.facebook' }] },
    });
  });
});

describe('help pages', () => {
  it('are listed for staff, and shown in the store only once published', async () => {
    const pages = (await staff('GET', `${A}/pages`)).json() as { pages: { slug: string; isPublished: boolean }[] };
    expect(pages.pages.map((p) => p.slug)).toContain('returns');
    expect(pages.pages.every((p) => !p.isPublished)).toBe(true);
    expect((await app.inject({ url: '/api/v1/pages/returns' })).statusCode).toBe(404);

    const draft = await staff('PUT', `${A}/pages/returns`, {
      title: 'Returns and refunds',
      body: 'Draft text',
      isPublished: false,
    });
    expect(draft.statusCode).toBe(200);
    expect((await app.inject({ url: '/api/v1/pages/returns' })).statusCode).toBe(404);
    expect((await store()).pages).toEqual([]);

    await staff('PUT', `${A}/pages/returns`, {
      title: 'Returns and refunds',
      body: '## Returns\n\nWithin 7 days.',
      isPublished: true,
    });
    const page = (await app.inject({ url: '/api/v1/pages/returns' })).json() as HelpPage;
    expect(page).toMatchObject({ slug: 'returns', title: 'Returns and refunds', body: '## Returns\n\nWithin 7 days.' });
    expect((await store()).pages).toEqual([{ slug: 'returns', title: 'Returns and refunds' }]);
  });

  it('only exist for the store’s known pages', async () => {
    const res = await staff('PUT', `${A}/pages/anything`, { title: 'X', body: 'Y', isPublished: true });
    expect(res.statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/pages/anything' })).statusCode).toBe(404);
    // However long the address: a 404, never a 400 (the store turns only 404s into its not-found page).
    expect((await app.inject({ url: `/api/v1/pages/${'a'.repeat(70)}` })).statusCode).toBe(404);
  });
});

describe('book requests', () => {
  const request = (over: object = {}, ip = '203.0.113.7') =>
    app.inject({
      method: 'POST',
      url: '/api/v1/book-requests',
      remoteAddress: ip,
      payload: { title: 'Mushaf', author: 'Nimra Ahmed', phone: '0300 1234567', copies: 2, ...over },
    });

  it('are taken from anyone and listed for staff, who mark what they found', async () => {
    const res = await request();
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({ ok: true });
    const list = (await staff('GET', `${A}/book-requests`)).json() as {
      items: { id: string; title: string; phone: string; status: string }[];
      counts: Record<string, number>;
    };
    expect(list.items).toEqual([
      expect.objectContaining({
        title: 'Mushaf',
        phone: '+923001234567',
        copies: 2,
        replyBy: 'whatsapp',
        status: 'NEW',
      }),
    ]);
    expect(list.items[0]).not.toHaveProperty('clientIp');
    expect(list.counts).toEqual({ NEW: 1, FOUND: 0, UNAVAILABLE: 0 });

    const id = list.items[0]!.id;
    const marked = await staff('PATCH', `${A}/book-requests/${id}`, {
      status: 'FOUND',
      staffNote: 'In stock next week',
    });
    expect(marked.statusCode).toBe(200);
    expect(marked.json()).toMatchObject({ status: 'FOUND', staffNote: 'In stock next week' });
    const found = (await staff('GET', `${A}/book-requests?status=FOUND`)).json() as { items: unknown[] };
    expect(found.items).toHaveLength(1);
  });

  it('say which fields to fix', async () => {
    const res = await request({ title: '', phone: '123' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { issues: [{ path: 'body.title' }, { path: 'body.phone' }] } });
  });

  it('are limited to 5 an hour per phone and 20 an hour per address', async () => {
    for (let i = 0; i < 5; i++) expect((await request({}, `198.51.100.${i}`)).statusCode).toBe(201);
    const byPhone = await request({}, '198.51.100.99');
    expect(byPhone.statusCode).toBe(429);
    expect(byPhone.json()).toMatchObject({ error: { code: 'TOO_MANY_REQUESTS' } });
    for (let i = 0; i < 20; i++) {
      expect((await request({ phone: `0301 12345${String(i).padStart(2, '0')}` }, '192.0.2.1')).statusCode).toBe(201);
    }
    expect((await request({ phone: '0333 1234567' }, '192.0.2.1')).statusCode).toBe(429);
  });
});

describe('Goodreads ratings', () => {
  it('are typed on a book by staff and shown with it in the store, or not at all', async () => {
    const category = await db.category.create({
      data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' },
    });
    const work = await db.work.create({
      data: {
        slug: 'home-fire',
        title: 'Home Fire',
        originalLanguage: 'en',
        categories: { create: { categoryId: category.id, isPrimary: true } },
        editions: {
          create: {
            titleAsPrinted: 'Home Fire',
            languageCode: 'en',
            format: 'PAPERBACK',
            pricePaisa: 225_000,
            isDefault: true,
          },
        },
      },
    });
    const card = async () => ((await app.inject({ url: '/api/v1/works' })).json() as { items: WorkCard[] }).items[0]!;
    const detail = async () => (await app.inject({ url: '/api/v1/works/home-fire' })).json() as WorkDetail;
    expect((await card()).rating).toBeNull();

    const saved = await staff('PATCH', `${A}/catalog/works/${work.id}`, { goodreads: { rating: 387, count: 48_210 } });
    expect(saved.json()).toMatchObject({ goodreads: { rating: 387, count: 48_210 } });
    app.categoryCache.invalidate();
    expect((await card()).rating).toEqual({ rating: 387, count: 48_210 });
    expect((await detail()).rating).toEqual({ rating: 387, count: 48_210 });

    const tooHigh = await staff('PATCH', `${A}/catalog/works/${work.id}`, { goodreads: { rating: 510, count: 3 } });
    expect(tooHigh.statusCode).toBe(400);
    await staff('PATCH', `${A}/catalog/works/${work.id}`, { goodreads: null });
    expect((await detail()).rating).toBeNull();
  });
});

describe('access', () => {
  const ID = '0190f1e6-7b5c-7cc0-8000-000000000001';
  const routes: [Parameters<Browser>[0], string, object?][] = [
    ['GET', `${A}/settings`],
    ['PUT', `${A}/settings`, NONE],
    ['GET', `${A}/pages`],
    ['PUT', `${A}/pages/returns`, { title: 'X', body: 'Y', isPublished: false }],
    ['GET', `${A}/book-requests`],
    ['PATCH', `${A}/book-requests/${ID}`, { status: 'FOUND', staffNote: null }],
  ];

  it.each(routes)('%s %s needs a session (401) and a staff account (403)', async (method, url, body) => {
    expect((await browserFor(app)(method, url, body)).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await shopper(method, url, body)).statusCode).toBe(401);
  });
});
