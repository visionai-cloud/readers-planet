import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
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

describe('GET /api/v1/sitemap', () => {
  it('lists only what shoppers can open: visible books, categories with books, and their authors', async () => {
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

    const res = await app.inject({ url: '/api/v1/sitemap' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.json()).toEqual({
      works: [{ slug: 'home-fire', updatedAt: shown.updatedAt.toISOString() }],
      categories: [{ path: 'fiction' }, { path: 'fiction/classics' }],
      authors: [{ slug: 'kamila-shamsie' }],
    });
  });

  it('is empty, not an error, for an empty catalog', async () => {
    const res = await app.inject({ url: '/api/v1/sitemap' });
    expect(res.json()).toEqual({ works: [], categories: [], authors: [] });
  });
});
