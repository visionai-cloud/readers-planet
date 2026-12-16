import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import type { CoverStore } from '../src/catalog/covers';
import { createUserWithPassword } from '../src/staff';
import { browserFor, enrolledStaff, PASSWORD, type Browser } from './session';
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

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]);
const jpeg = { 'content-type': 'image/jpeg' };

let staff: Browser;
let edition: { id: string };
const coverUrl = () => `/api/v1/admin/catalog/editions/${edition.id}/cover`;

beforeEach(async () => {
  await resetTables(db);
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

describe('uploading a cover', () => {
  it('stores the image under a content-named path and shows it on the store', async () => {
    const res = await staff('PUT', coverUrl(), JPEG, jpeg);
    expect(res.statusCode).toBe(200);
    const { coverPath } = res.json() as { coverPath: string };
    expect(coverPath).toMatch(new RegExp(`^editions/${edition.id}/[0-9a-f]{16}\\.jpg$`));
    expect(stored.get(coverPath)).toEqual({ body: JPEG, contentType: 'image/jpeg' });

    const book = (await app.inject({ url: '/api/v1/works/mindset' })).json();
    expect(book.editions[0].coverPath).toBe(coverPath);
    const list = (await app.inject({ url: '/api/v1/works' })).json();
    expect(list.items[0].edition.coverPath).toBe(coverPath);
  });

  it('replaces an earlier cover, and can remove it (the book falls back to its drawn cover)', async () => {
    await staff('PUT', coverUrl(), JPEG, jpeg);
    const second = await staff('PUT', coverUrl(), PNG, { 'content-type': 'image/png' });
    expect(second.json().coverPath).toMatch(/\.png$/);
    expect((await db.edition.findUniqueOrThrow({ where: { id: edition.id } })).coverPath).toBe(second.json().coverPath);

    const removed = await staff('DELETE', coverUrl());
    expect(removed.statusCode).toBe(200);
    expect(removed.json()).toEqual({ coverPath: null });
    expect((await db.edition.findUniqueOrThrow({ where: { id: edition.id } })).coverPath).toBeNull();
  });

  it('takes a replaced or removed cover out of the bucket, so it is no longer served', async () => {
    const first = (await staff('PUT', coverUrl(), JPEG, jpeg)).json().coverPath;
    const second = (await staff('PUT', coverUrl(), PNG, { 'content-type': 'image/png' })).json().coverPath;
    expect([...stored.keys()]).toEqual([second]);
    // The same image again keeps its one copy.
    await staff('PUT', coverUrl(), PNG, { 'content-type': 'image/png' });
    expect([...stored.keys()]).toEqual([second]);
    await staff('DELETE', coverUrl());
    expect(stored.size).toBe(0);
    expect(first).not.toBe(second);
  });

  it('still saves the change when the old image could not be removed (a leftover file is harmless)', async () => {
    await staff('PUT', coverUrl(), JPEG, jpeg);
    failRemoval = true;
    const replaced = await staff('PUT', coverUrl(), PNG, { 'content-type': 'image/png' });
    expect(replaced.statusCode).toBe(200);
    expect((await staff('DELETE', coverUrl())).statusCode).toBe(200);
  });

  it('takes JPEG, PNG or WebP only, checked from the file itself', async () => {
    const svg = await staff('PUT', coverUrl(), Buffer.from('<svg/>'), { 'content-type': 'image/svg+xml' });
    expect(svg.statusCode).toBe(415);
    const disguised = await staff('PUT', coverUrl(), Buffer.from('<svg onload="x()"/>'), jpeg);
    expect(disguised.statusCode).toBe(400);
    expect(disguised.json()).toMatchObject({ error: { code: 'NOT_AN_IMAGE' } });
    expect(stored.size).toBe(0);
  });

  it('stores an image by what its bytes are, whatever its name made the browser call it', async () => {
    // A PNG saved as cover.jpg: the browser says image/jpeg.
    const renamed = await staff('PUT', coverUrl(), PNG, jpeg);
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().coverPath).toMatch(/\.png$/);
    expect([...stored.values()][0]?.contentType).toBe('image/png');
    // A system that doesn't know the file's type sends no image type at all.
    const unknown = await staff('PUT', coverUrl(), JPEG, { 'content-type': 'application/octet-stream' });
    expect(unknown.statusCode).toBe(200);
    expect(unknown.json().coverPath).toMatch(/\.jpg$/);
  });

  it('answers 400, not a server error, for an upload with no file', async () => {
    const res = await staff('PUT', coverUrl());
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_AN_IMAGE' } });
  });

  it('refuses a file over 5 MB (the bucket’s own limit)', async () => {
    const big = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await staff('PUT', coverUrl(), big, jpeg);
    expect(res.statusCode).toBe(413);
    expect(res.json()).toMatchObject({ error: { message: expect.stringMatching(/5 MB/) } });
    expect(stored.size).toBe(0);
  });

  it('is 404 for an unknown edition, and 503 where storage is not set up', async () => {
    const missingDelete = await staff(
      'DELETE',
      '/api/v1/admin/catalog/editions/00000000-0000-4000-8000-000000000000/cover',
    );
    expect(missingDelete.statusCode).toBe(404);
    const missing = await staff(
      'PUT',
      '/api/v1/admin/catalog/editions/00000000-0000-4000-8000-000000000000/cover',
      JPEG,
      jpeg,
    );
    expect(missing.statusCode).toBe(404);
    const other = await enrolledStaff(noStorage, db);
    const res = await other('PUT', coverUrl(), JPEG, jpeg);
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: { code: 'COVERS_UNAVAILABLE' } });
  });

  it('is for staff only', async () => {
    expect((await browserFor(app)('PUT', coverUrl(), JPEG, jpeg)).statusCode).toBe(401);
    expect((await browserFor(app)('DELETE', coverUrl())).statusCode).toBe(401);
    await createUserWithPassword(db, {
      email: 'shopper@example.test',
      name: 'S',
      password: PASSWORD,
      role: 'CUSTOMER',
    });
    const shopper = browserFor(app);
    await shopper('POST', '/api/auth/sign-in/email', { email: 'shopper@example.test', password: PASSWORD });
    expect((await shopper('PUT', coverUrl(), JPEG, jpeg)).statusCode).toBe(403);
    expect((await shopper('DELETE', coverUrl())).statusCode).toBe(403);
    const crossSite = await staff('PUT', coverUrl(), JPEG, { ...jpeg, origin: 'https://evil.example' });
    expect(crossSite.statusCode).toBe(403);
    expect(stored.size).toBe(0);
  });
});
