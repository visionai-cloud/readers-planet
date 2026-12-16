import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { sitemapIndex, sitemapWorks } from '../src/catalog/sitemap';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
});

/** A book in `categoryId`, with an active edition unless `edition: false`, and an author/translator. */
async function book(
  slug: string,
  categoryId: string,
  { isActive = true, edition = true, people = [] as [string, 'AUTHOR' | 'TRANSLATOR'][] } = {},
) {
  const work = await db.work.create({
    data: {
      slug,
      title: slug,
      originalLanguage: 'en',
      isActive,
      categories: { create: { categoryId, isPrimary: true } },
      contributors: {
        create: await Promise.all(
          people.map(async ([name, role], position) => ({
            role,
            position,
            contributor: { connectOrCreate: { where: { slug: name }, create: { slug: name, name } } },
          })),
        ),
      },
    },
  });
  if (edition) {
    await db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: slug,
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa: 100_000,
        isDefault: true,
      },
    });
  }
  return work;
}

describe('the sitemap API', () => {
  it('lists only what shoppers can open: categories with books, their authors, and pages of visible books', async () => {
    const fiction = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
    const classics = await db.category.create({
      data: { slug: 'classics', path: 'fiction/classics', depth: 1, name: 'Classics', parentId: fiction.id },
    });
    await db.category.create({ data: { slug: 'empty', path: 'empty', depth: 0, name: 'Empty' } });
    const archive = await db.category.create({
      data: { slug: 'archive', path: 'archive', depth: 0, name: 'Archive', isActive: false },
    });
    const shown = await book('home-fire', classics.id, {
      people: [
        ['kamila-shamsie', 'AUTHOR'],
        ['a-translator', 'TRANSLATOR'],
      ],
    });
    await book('hidden-book', classics.id, { isActive: false, people: [['hidden-author', 'AUTHOR']] });
    await book('no-edition', classics.id, { edition: false });
    await book('archived', archive.id, { people: [['archived-author', 'AUTHOR']] });

    const index = await app.inject({ url: '/api/v1/sitemap' });
    expect(index.statusCode).toBe(200);
    expect(index.headers['cache-control']).toBe('public, max-age=3600');
    expect(index.json()).toEqual({
      categories: [{ path: 'fiction' }, { path: 'fiction/classics' }],
      authors: [{ slug: 'kamila-shamsie' }],
      workPages: 1,
    });

    const works = await app.inject({ url: '/api/v1/sitemap/works?page=1' });
    expect(works.statusCode).toBe(200);
    expect(works.headers['cache-control']).toBe('public, max-age=3600');
    const edition = await db.edition.findFirstOrThrow({ where: { workId: shown.id } });
    const latest = [shown.updatedAt, edition.updatedAt].sort((a, b) => +b - +a)[0]!;
    expect(works.json()).toEqual({ items: [{ slug: 'home-fire', updatedAt: latest.toISOString() }] });
  });

  it("dates a book by its latest change, an edition's included (a new cover or price)", async () => {
    const category = await db.category.create({
      data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' },
    });
    const work = await book('home-fire', category.id);
    const later = new Date(work.updatedAt.getTime() + 86_400_000);
    await db.$executeRaw`UPDATE "Edition" SET "updatedAt" = ${later} WHERE "workId" = ${work.id}::uuid`;
    const works = await app.inject({ url: '/api/v1/sitemap/works?page=1' });
    expect(works.json().items[0].updatedAt).toBe(later.toISOString());
  });

  it('splits books into pages, so no sitemap file passes its limit', async () => {
    const category = await db.category.create({
      data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' },
    });
    for (const slug of ['a-book', 'b-book', 'c-book']) await book(slug, category.id);
    const { visible } = await app.categoryCache.get();
    expect(await sitemapIndex(db, visible, new Map(), 2)).toMatchObject({ workPages: 2 });
    expect((await sitemapWorks(db, visible, 1, 2)).items.map((w) => w.slug)).toEqual(['a-book', 'b-book']);
    expect((await sitemapWorks(db, visible, 2, 2)).items.map((w) => w.slug)).toEqual(['c-book']);
    expect((await sitemapWorks(db, visible, 3, 2)).items).toEqual([]);
  });

  it('is empty, not an error, for an empty catalog, and refuses a page that is not a number', async () => {
    expect((await app.inject({ url: '/api/v1/sitemap' })).json()).toEqual({
      categories: [],
      authors: [],
      workPages: 0,
    });
    expect((await app.inject({ url: '/api/v1/sitemap/works?page=1' })).json()).toEqual({ items: [] });
    expect((await app.inject({ url: '/api/v1/sitemap/works?page=x' })).statusCode).toBe(400);
  });
});
