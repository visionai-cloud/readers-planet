import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import { MAX_SAMPLE_PAGES, VIDEO_LINK_PROBLEM } from '@rp/shared/look-inside';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import type { CoverStore } from '../src/catalog/covers';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const stored = new Map<string, { body: Buffer; contentType: string }>();
let failRemoval = false;
const covers: CoverStore = {
  put: async (path, body, contentType) => void stored.set(path, { body, contentType }),
  remove: async (path) => {
    if (failRemoval) throw new Error('Storage is down');
    stored.delete(path);
  },
};
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, covers });
const noStorage: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await Promise.all([app.close(), noStorage.close()]);
  await db.$disconnect();
});

/** A distinct JPEG (or PNG) each time: pages are named by their content. */
let made = 0;
const jpegFile = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, ++made)]);
const pngFile = () =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, ++made)]);
const jpeg = { 'content-type': 'image/jpeg' };
const VIDEO_ID = 'dQw4w9WgXcQ';
const MISSING = '00000000-0000-4000-8000-000000000000';

let staff: Browser;
let workId: string;
let edition: { id: string };
const A = '/api/v1/admin/catalog';
const pagesUrl = (id = edition.id) => `${A}/editions/${id}/pages`;
type Page = { id: string; path: string; caption: string | null };
const addPage = async (file = jpegFile()) => {
  const res = await staff('POST', pagesUrl(), file, jpeg);
  expect(res.statusCode).toBe(201);
  return (res.json() as { pages: Page[] }).pages;
};
const storeEdition = async () => {
  const book = (await app.inject({ url: '/api/v1/works/mindset' })).json();
  return book.editions[0] as { videoUrl: string | null; samplePages: Page[] };
};

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  stored.clear();
  failRemoval = false;
  const category = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  const work = await db.work.create({
    data: {
      slug: 'mindset',
      title: 'Mindset',
      originalLanguage: 'en',
      categories: { create: { categoryId: category.id, isPrimary: true } },
    },
  });
  workId = work.id;
  edition = await db.edition.create({
    data: {
      workId: work.id,
      titleAsPrinted: 'Mindset',
      languageCode: 'en',
      format: 'PAPERBACK',
      pricePaisa: 155_000,
      stockQty: 3,
      isDefault: true,
    },
  });
  staff = await enrolledStaff(app, db);
});

describe('sample pages', () => {
  it('go in at the end, under content-named paths, and the store and the editor show them in order', async () => {
    const first = jpegFile();
    const one = await addPage(first);
    expect(one).toEqual([{ id: expect.any(String), path: expect.any(String), caption: null }]);
    expect(one[0]!.path).toMatch(new RegExp(`^editions/${edition.id}/pages/[0-9a-f]{16}\\.jpg$`));
    expect(stored.get(one[0]!.path)).toEqual({ body: first, contentType: 'image/jpeg' });

    const two = await addPage(pngFile());
    expect(two.map((p) => p.id)).toEqual([one[0]!.id, expect.any(String)]);
    expect(two[1]!.path).toMatch(/\.png$/);

    expect((await storeEdition()).samplePages).toEqual(two);
    const editor = (await staff('GET', `${A}/works/${workId}`)).json();
    expect(editor.editions[0].samplePages).toEqual(two);
    expect(editor.editions[0].videoUrl).toBeNull();
  });

  it('take a caption, a new order, or go; a page taken off leaves the bucket', async () => {
    await addPage();
    await addPage();
    const [p1, p2, p3] = await addPage();

    const captioned = await staff('PATCH', `${pagesUrl()}/${p2!.id}`, { caption: '  Contents ' });
    expect(captioned.statusCode).toBe(200);
    expect(captioned.json().pages[1]).toEqual({ ...p2, caption: 'Contents' });
    const cleared = await staff('PATCH', `${pagesUrl()}/${p2!.id}`, { caption: '' });
    expect(cleared.json().pages[1].caption).toBeNull();
    const long = await staff('PATCH', `${pagesUrl()}/${p2!.id}`, { caption: 'x'.repeat(61) });
    expect(long.statusCode).toBe(400);

    const ordered = await staff('PUT', `${pagesUrl()}/order`, { ids: [p3!.id, p1!.id, p2!.id] });
    expect(ordered.statusCode).toBe(200);
    expect(ordered.json().pages.map((p: Page) => p.id)).toEqual([p3!.id, p1!.id, p2!.id]);
    expect((await storeEdition()).samplePages.map((p) => p.id)).toEqual([p3!.id, p1!.id, p2!.id]);
    // A page added now goes after the last one, whatever the order was.
    const [, , , p4] = await addPage();
    expect((await storeEdition()).samplePages.map((p) => p.id)).toEqual([p3!.id, p1!.id, p2!.id, p4!.id]);

    const removed = await staff('DELETE', `${pagesUrl()}/${p1!.id}`);
    expect(removed.statusCode).toBe(200);
    expect(removed.json().pages.map((p: Page) => p.id)).toEqual([p3!.id, p2!.id, p4!.id]);
    expect(stored.has(p1!.path)).toBe(false);
    expect(stored.size).toBe(3);
    // Storage down: the page still goes (a leftover file is only storage).
    failRemoval = true;
    expect((await staff('DELETE', `${pagesUrl()}/${p2!.id}`)).statusCode).toBe(200);
    expect((await storeEdition()).samplePages.map((p) => p.id)).toEqual([p3!.id, p4!.id]);
  });

  it('refuse the same image twice, a page past the limit, and an order that isn’t every page once', async () => {
    const file = jpegFile();
    await addPage(file);
    const again = await staff('POST', pagesUrl(), file, jpeg);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: { code: 'SAME_PAGE' } });

    const [only] = await db.samplePage.findMany({ where: { editionId: edition.id } });
    await db.samplePage.createMany({
      data: Array.from({ length: MAX_SAMPLE_PAGES - 1 }, (_, i) => ({
        editionId: edition.id,
        path: `editions/${edition.id}/pages/filler-${i}.jpg`,
        position: i + 1,
      })),
    });
    const full = await staff('POST', pagesUrl(), jpegFile(), jpeg);
    expect(full.statusCode).toBe(409);
    expect(full.json()).toMatchObject({ error: { code: 'TOO_MANY_PAGES', message: expect.stringMatching(/20/) } });
    expect(stored.size).toBe(1);

    const all = await db.samplePage.findMany({ where: { editionId: edition.id }, select: { id: true } });
    const missingOne = await staff('PUT', `${pagesUrl()}/order`, { ids: all.slice(1).map((p) => p.id) });
    expect(missingOne.statusCode).toBe(409);
    expect(missingOne.json()).toMatchObject({ error: { code: 'PAGES_CHANGED' } });
    const twice = await staff('PUT', `${pagesUrl()}/order`, { ids: [only!.id, only!.id] });
    expect(twice.statusCode).toBe(400);
  });

  it('take JPEG, PNG or WebP only, checked from the file itself, up to 5 MB', async () => {
    const svg = await staff('POST', pagesUrl(), Buffer.from('<svg/>'), { 'content-type': 'image/svg+xml' });
    expect(svg.statusCode).toBe(415);
    const disguised = await staff('POST', pagesUrl(), Buffer.from('<svg onload="x()"/>'), jpeg);
    expect(disguised.statusCode).toBe(400);
    expect(disguised.json()).toMatchObject({ error: { code: 'NOT_AN_IMAGE' } });
    const empty = await staff('POST', pagesUrl());
    expect(empty.statusCode).toBe(400);
    const big = await staff('POST', pagesUrl(), Buffer.concat([jpegFile(), Buffer.alloc(5 * 1024 * 1024)]), jpeg);
    expect(big.statusCode).toBe(413);
    expect(big.json()).toMatchObject({ error: { message: expect.stringMatching(/5 MB/) } });
    // Sent as plain bytes, it is stored as what it is.
    const unknown = await staff('POST', pagesUrl(), pngFile(), { 'content-type': 'application/octet-stream' });
    expect(unknown.statusCode).toBe(201);
    expect(unknown.json().pages[0].path).toMatch(/\.png$/);
    expect(stored.size).toBe(1);
  });

  it('are 404 for an unknown edition or page (or another edition’s page), and 503 without storage', async () => {
    expect((await staff('POST', pagesUrl(MISSING), jpegFile(), jpeg)).statusCode).toBe(404);
    expect((await staff('PUT', `${pagesUrl(MISSING)}/order`, { ids: [MISSING] })).statusCode).toBe(404);
    expect((await staff('PATCH', `${pagesUrl()}/${MISSING}`, { caption: 'Contents' })).statusCode).toBe(404);
    expect((await staff('DELETE', `${pagesUrl()}/${MISSING}`)).statusCode).toBe(404);

    const other = await db.edition.create({
      data: { workId, titleAsPrinted: 'Mindset', languageCode: 'en', format: 'HARDCOVER', pricePaisa: 250_000 },
    });
    const [theirs] = (await staff('POST', pagesUrl(other.id), jpegFile(), jpeg)).json().pages as Page[];
    expect((await staff('PATCH', `${pagesUrl()}/${theirs!.id}`, { caption: 'Mine' })).statusCode).toBe(404);
    expect((await staff('DELETE', `${pagesUrl()}/${theirs!.id}`)).statusCode).toBe(404);
    expect((await staff('PUT', `${pagesUrl()}/order`, { ids: [theirs!.id] })).statusCode).toBe(409);
    expect(await db.samplePage.count({ where: { editionId: other.id } })).toBe(1);

    const elsewhere = await enrolledStaff(noStorage, db);
    const res = await elsewhere('POST', pagesUrl(), jpegFile(), jpeg);
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: { code: 'COVERS_UNAVAILABLE' } });
    expect(await db.samplePage.count({ where: { editionId: edition.id } })).toBe(0);
  });

  it('of an edition the store doesn’t show stay off the store, and go when the edition goes', async () => {
    const hidden = await db.edition.create({
      data: {
        workId,
        titleAsPrinted: 'Mindset',
        languageCode: 'en',
        format: 'HARDCOVER',
        pricePaisa: 250_000,
        isActive: false,
        samplePages: { create: { path: 'editions/x/pages/a.jpg', position: 0 } },
      },
    });
    const book = (await app.inject({ url: '/api/v1/works/mindset' })).json();
    expect(book.editions.map((e: { id: string }) => e.id)).toEqual([edition.id]);
    await db.edition.delete({ where: { id: hidden.id } });
    expect(await db.samplePage.count()).toBe(0);
  });
});

describe('the flip-through video', () => {
  const videoUrl = () => `${A}/editions/${edition.id}/video`;

  it('is set from any YouTube link, kept in one form, shown on the store, and taken off', async () => {
    const set = await staff('PUT', videoUrl(), { videoUrl: `https://youtu.be/${VIDEO_ID}?si=abc` });
    expect(set.statusCode).toBe(200);
    expect(set.json()).toEqual({ videoUrl: `https://www.youtube.com/watch?v=${VIDEO_ID}` });
    expect((await storeEdition()).videoUrl).toBe(`https://www.youtube.com/watch?v=${VIDEO_ID}`);

    const short = await staff('PUT', videoUrl(), { videoUrl: `https://youtube.com/shorts/${VIDEO_ID}` });
    expect(short.json()).toEqual({ videoUrl: `https://www.youtube.com/shorts/${VIDEO_ID}` });
    const editor = (await staff('GET', `${A}/works/${workId}`)).json();
    expect(editor.editions[0].videoUrl).toBe(`https://www.youtube.com/shorts/${VIDEO_ID}`);

    const off = await staff('PUT', videoUrl(), { videoUrl: null });
    expect(off.json()).toEqual({ videoUrl: null });
    expect((await storeEdition()).videoUrl).toBeNull();
  });

  it('says what to paste for a link that isn’t a YouTube video, and is 404 for an unknown edition', async () => {
    const vimeo = await staff('PUT', videoUrl(), { videoUrl: 'https://vimeo.com/123456' });
    expect(vimeo.statusCode).toBe(400);
    expect(vimeo.json().error.issues[0]).toMatchObject({ path: 'body.videoUrl', message: VIDEO_LINK_PROBLEM });
    const missing = await staff('PUT', `${A}/editions/${MISSING}/video`, { videoUrl: null });
    expect(missing.statusCode).toBe(404);
    expect((await db.edition.findUniqueOrThrow({ where: { id: edition.id } })).videoUrl).toBeNull();
  });
});

describe('Look inside', () => {
  it('is for staff only', async () => {
    const [page] = await addPage();
    const routes = [
      ['POST', pagesUrl(), jpegFile(), jpeg],
      ['PATCH', `${pagesUrl()}/${page!.id}`, { caption: 'Contents' }, {}],
      ['PUT', `${pagesUrl()}/order`, { ids: [page!.id] }, {}],
      ['DELETE', `${pagesUrl()}/${page!.id}`, undefined, {}],
      ['PUT', `${A}/editions/${edition.id}/video`, { videoUrl: `https://youtu.be/${VIDEO_ID}` }, {}],
    ] as const;
    const guest = browserFor(app);
    const shopper = await signedUpCustomer(app);
    for (const [method, url, body, headers] of routes) {
      expect((await guest(method, url, body, headers)).statusCode, `${method} ${url} as a guest`).toBe(401);
      expect((await shopper(method, url, body, headers)).statusCode, `${method} ${url} as a customer`).toBe(401);
      const crossSite = await staff(method, url, body, { ...headers, origin: 'https://evil.example' });
      expect(crossSite.statusCode, `${method} ${url} from another site`).toBe(403);
    }
    expect(await storeEdition()).toMatchObject({ videoUrl: null, samplePages: [{ id: page!.id, caption: null }] });
    expect(stored.size).toBe(1);
  });
});
