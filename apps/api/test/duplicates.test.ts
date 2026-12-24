import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { DuplicatePair } from '@rp/shared/duplicates';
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

const A = '/api/v1/admin/catalog/contributors';
let staff: Browser;
let category: { id: string };
let books = 0;

const person = (name: string, extra: object = {}) =>
  db.contributor.create({ data: { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), ...extra } });
/** A visible book with these people as its authors, in order. */
const book = async (...authors: { id: string }[]) => {
  const n = ++books;
  return db.work.create({
    data: {
      slug: `book-${n}`,
      title: `Book ${n}`,
      originalLanguage: 'ur',
      categories: { create: { categoryId: category.id, isPrimary: true } },
      contributors: { create: authors.map((a, i) => ({ contributorId: a.id, role: 'AUTHOR' as const, position: i })) },
      editions: {
        create: { titleAsPrinted: `Book ${n}`, languageCode: 'ur', format: 'PAPERBACK', pricePaisa: 100_000 },
      },
    },
    include: { editions: true },
  });
};
const pairs = async () => (await staff('GET', `${A}/duplicates`)).json().pairs as DuplicatePair[];
const names = (list: DuplicatePair[]) => list.map((p) => [p.keep.name, p.other.name, p.why]);

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  category = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  staff = await enrolledStaff(app, db);
});

describe('possible duplicate people', () => {
  it('are names alike once spaces go, the same Urdu name, or a close spelling; the one with more books is kept', async () => {
    const umera = await person('Umera Ahmed', { nameUr: 'عمیرہ احمد' });
    const umaira = await person('Umaira Ahmad', { nameUr: 'عمیرہ احمد' });
    const qudrat = await person('Qudrat Ullah Shahab');
    const qudratullah = await person('Qudratullah Shahab');
    const ashfaq = await person('Ashfaq Ahmed');
    const ashfaqA = await person('Ashfaq Ahmad');
    await person('Bano Qudsia');
    await person('Mohsin Hamid');
    await book(umera);
    await book(umera);
    await book(umera);
    await book(umaira);
    await book(qudratullah);
    await book(ashfaq);
    await book(ashfaq);
    await book(ashfaqA);

    expect(names(await pairs())).toEqual([
      ['Umera Ahmed', 'Umaira Ahmad', 'urdu'],
      ['Ashfaq Ahmed', 'Ashfaq Ahmad', 'sound'],
      ['Qudratullah Shahab', 'Qudrat Ullah Shahab', 'spacing'],
    ]);
    const [first] = await pairs();
    expect(first).toMatchObject({ keep: { id: umera.id, workCount: 3 }, other: { id: umaira.id, workCount: 1 } });
    expect(qudrat.id).toBeTruthy();
  });

  it('sound alike with other vowels or doubled letters; a close spelling counts too; different people don’t', async () => {
    await person('Mohsin Hamid');
    await person('Mohsin Hameed');
    await person('Mustansar Hussain Tarar');
    // A typo that changes a consonant: not the same sound, but a close spelling.
    await person('Mustansar Hussain Tarad');
    await person('Muhammad Iqbal');
    await person('Muhammad Ali');
    await person('Mohsin Naqvi');
    expect(names(await pairs()).sort()).toEqual(
      [
        ['Mohsin Hamid', 'Mohsin Hameed', 'sound'],
        ['Mustansar Hussain Tarar', 'Mustansar Hussain Tarad', 'spelling'],
      ].sort(),
    );
  });

  it('leave out two people staff said are different, whichever way round they say it', async () => {
    const a = await person('Ashfaq Ahmed');
    const b = await person('Ashfaq Ahmad');
    expect(await pairs()).toHaveLength(1);
    const res = await staff('POST', `${A}/distinct`, { a: b.id, b: a.id });
    expect(res.statusCode).toBe(204);
    expect(await pairs()).toEqual([]);
    // Again: no change.
    expect((await staff('POST', `${A}/distinct`, { a: a.id, b: b.id })).statusCode).toBe(204);
    expect(await db.contributorDistinct.count()).toBe(1);
    expect((await staff('POST', `${A}/distinct`, { a: a.id, b: a.id })).statusCode).toBe(400);
    const missing = await staff('POST', `${A}/distinct`, { a: a.id, b: '00000000-0000-4000-8000-000000000000' });
    expect(missing.statusCode).toBe(404);
  });
});

describe('merging one person into another', () => {
  it('moves their books, editions and page address, keeps their spellings, fills blanks, and removes them', async () => {
    const keep = await person('Umera Ahmed', { aliases: ['Umera Ahmad'] });
    const merge = await person('Umaira Ahmed', {
      nameUr: 'عمیرہ احمد',
      bio: 'Novelist.',
      photoPath: 'authors/x/photo.jpg',
      aliases: ['UMERA AHMAD', 'Umeira Ahmed'],
      oldSlugs: { create: { slug: 'umaira-ahmed-old' } },
    });
    const own = await book(merge);
    const shared = await book(keep, merge);
    await db.editionContributor.create({
      data: { editionId: own.editions[0]!.id, contributorId: merge.id, role: 'TRANSLATOR' },
    });

    const res = await staff('POST', `${A}/${merge.id}/merge`, { into: keep.id });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ kept: { id: keep.id, slug: keep.slug, name: 'Umera Ahmed' } });

    expect(await db.contributor.findUnique({ where: { id: merge.id } })).toBeNull();
    const kept = await db.contributor.findUniqueOrThrow({ where: { id: keep.id } });
    expect(kept).toMatchObject({ nameUr: 'عمیرہ احمد', bio: 'Novelist.', photoPath: 'authors/x/photo.jpg' });
    // Their name joins the other spellings; the same spelling in another case only once.
    expect(kept.aliases).toEqual(['Umera Ahmad', 'Umaira Ahmed', 'Umeira Ahmed']);
    // Each book credits the kept person once.
    const credits = await db.workContributor.findMany({ where: { workId: { in: [own.id, shared.id] } } });
    expect(credits.map((c) => [c.workId, c.contributorId]).sort()).toEqual(
      [
        [own.id, keep.id],
        [shared.id, keep.id],
      ].sort(),
    );
    expect(await db.editionContributor.findFirst({ where: { editionId: own.editions[0]!.id } })).toMatchObject({
      contributorId: keep.id,
      role: 'TRANSLATOR',
    });
    // Their page, and the old address that led to it, lead to the kept person's.
    const old = await app.inject({ url: `/api/v1/contributors/${merge.slug}` });
    expect(old.statusCode).toBe(301);
    expect(old.json()).toMatchObject({ error: { code: 'MOVED', slug: keep.slug } });
    expect((await app.inject({ url: '/api/v1/contributors/umaira-ahmed-old' })).json()).toMatchObject({
      error: { slug: keep.slug },
    });
    // The store finds the kept person's books by the merged spelling.
    const found = (await app.inject({ url: '/api/v1/works?q=Umaira' })).json();
    expect(found.items.map((w: { slug: string }) => w.slug).sort()).toEqual([own.slug, shared.slug].sort());
  });

  it('moves their followers to the kept person, once for someone who followed both', async () => {
    const keep = await person('Umera Ahmed');
    const merge = await person('Umaira Ahmed');
    const reader = (n: number) => db.user.create({ data: { email: `reader-${n}@example.test`, name: `Reader ${n}` } });
    const [one, both] = await Promise.all([reader(1), reader(2)]);
    await db.alert.createMany({
      data: [
        { userId: one.id, kind: 'NEW_BOOKS', contributorId: merge.id, channel: 'EMAIL' },
        { userId: both.id, kind: 'NEW_BOOKS', contributorId: merge.id, channel: 'EMAIL' },
        { userId: both.id, kind: 'NEW_BOOKS', contributorId: keep.id, channel: 'EMAIL' },
      ],
    });
    expect((await staff('POST', `${A}/${merge.id}/merge`, { into: keep.id })).statusCode).toBe(200);
    const follows = await db.alert.findMany({ where: { kind: 'NEW_BOOKS' }, orderBy: { userId: 'asc' } });
    expect(follows.map((f) => [f.userId, f.contributorId]).sort()).toEqual(
      [
        [one.id, keep.id],
        [both.id, keep.id],
      ].sort(),
    );
  });

  it('keeps the kept person’s own details where they have them', async () => {
    const keep = await person('Bano Qudsia', { nameUr: 'بانو قدسیہ', bio: 'Her own.' });
    const merge = await person('Bano Qudsiya', { nameUr: 'بانو قدسیا', bio: 'Another.' });
    await staff('POST', `${A}/${merge.id}/merge`, { into: keep.id });
    expect(await db.contributor.findUniqueOrThrow({ where: { id: keep.id } })).toMatchObject({
      nameUr: 'بانو قدسیہ',
      bio: 'Her own.',
    });
  });

  it('refuses merging someone into themselves, and is 404 for someone who isn’t there', async () => {
    const one = await person('Bano Qudsia');
    const same = await staff('POST', `${A}/${one.id}/merge`, { into: one.id });
    expect(same.statusCode).toBe(400);
    expect(same.json()).toMatchObject({ error: { code: 'SAME_PERSON' } });
    const missing = await staff('POST', `${A}/${one.id}/merge`, { into: '00000000-0000-4000-8000-000000000000' });
    expect(missing.statusCode).toBe(404);
    expect(await db.contributor.count()).toBe(1);
  });
});

describe('possible duplicates and merging', () => {
  it('are for staff only', async () => {
    const a = await person('Ashfaq Ahmed');
    const b = await person('Ashfaq Ahmad');
    const routes = [
      ['GET', `${A}/duplicates`, undefined],
      ['POST', `${A}/${b.id}/merge`, { into: a.id }],
      ['POST', `${A}/distinct`, { a: a.id, b: b.id }],
    ] as const;
    const guest = browserFor(app);
    const shopper = await signedUpCustomer(app);
    for (const [method, url, body] of routes) {
      expect((await guest(method, url, body)).statusCode, `${method} ${url} as a guest`).toBe(401);
      expect((await shopper(method, url, body)).statusCode, `${method} ${url} as a customer`).toBe(401);
      if (method === 'POST') {
        expect((await staff(method, url, body, { origin: 'https://evil.example' })).statusCode).toBe(403);
      }
    }
    expect(await db.contributor.count()).toBe(2);
    expect(await db.contributorDistinct.count()).toBe(0);
  });
});
