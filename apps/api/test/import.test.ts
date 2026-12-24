import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { ImportReport } from '@rp/shared/catalog-import';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { readImport } from '@rp/shared/catalog-import';
import { buildApp } from '../src/app';
import { applyImport, loadSnapshot, planImport } from '../src/catalog/import';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const URL = '/api/v1/admin/catalog/import';
const HEADER = 'ISBN,Title,Title (Urdu),Author,Language,Format,Publisher,Price,Sale price,Stock,Category,Supplier';
const file = (...lines: string[]) => [HEADER, ...lines].join('\r\n');
let staff: Browser;

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  const fiction = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  const author = await db.contributor.create({ data: { slug: 'james-clear', name: 'James Clear' } });
  const publisher = await db.publisher.create({ data: { slug: 'sample-press', name: 'Sample Press' } });
  await db.work.create({
    data: {
      slug: 'atomic-habits',
      title: 'Atomic Habits',
      originalLanguage: 'en',
      categories: { create: { categoryId: fiction.id, isPrimary: true } },
      contributors: { create: { contributorId: author.id, role: 'AUTHOR', position: 0 } },
      editions: {
        create: {
          titleAsPrinted: 'Atomic Habits',
          languageCode: 'en',
          format: 'PAPERBACK',
          publisherId: publisher.id,
          isbn13: '9780735211292',
          pricePaisa: 146_000,
          salePricePaisa: 109_500,
          stockQty: 12,
          isDefault: true,
        },
      },
    },
  });
  staff = await enrolledStaff(app, db);
});

const send = async (csv: string, apply = false) => {
  const res = await staff('POST', URL, { csv, apply });
  expect(res.statusCode).toBe(200);
  return res.json() as ImportReport;
};

describe('importing the catalog', () => {
  const csv = file(
    '9780735211292,,,,,,,"1,500",,20,,',
    '9780141036144,1984,,George Orwell; James Clear,English,Paperback,Penguin,650,,4,fiction,Penguin',
    ',1984,,George Orwell,Urdu,Hardcover,,500,,,fiction,Kitab Ghar',
  );

  it('checks a file first, saving nothing', async () => {
    const report = await send(csv);
    expect(report).toMatchObject({
      applied: false,
      problems: [],
      counts: { book: 1, edition: 1, update: 1, error: 0 },
    });
    expect(report.rows.map((r) => [r.line, r.action])).toEqual([
      [2, 'update'],
      [3, 'book'],
      [4, 'edition'],
    ]);
    expect(await db.work.count()).toBe(1);
    expect((await db.edition.findFirstOrThrow()).stockQty).toBe(12);
  });

  it('then saves it: updates, a new book with its people, publisher, category and editions, on the store at once', async () => {
    const report = await send(csv, true);
    expect(report).toMatchObject({ applied: true, counts: { book: 1, edition: 1, update: 1 } });

    expect(await db.edition.findUniqueOrThrow({ where: { isbn13: '9780735211292' } })).toMatchObject({
      pricePaisa: 150_000,
      salePricePaisa: 109_500,
      stockQty: 20,
    });
    const book = await db.work.findUniqueOrThrow({
      where: { slug: '1984' },
      include: {
        contributors: { orderBy: { position: 'asc' }, include: { contributor: true } },
        categories: true,
        editions: { orderBy: { createdAt: 'asc' }, include: { publisher: true, supplier: true } },
      },
    });
    expect(book.contributors.map((c) => [c.contributor.name, c.role])).toEqual([
      ['George Orwell', 'AUTHOR'],
      ['James Clear', 'AUTHOR'],
    ]);
    expect(book.categories).toHaveLength(1);
    expect(book.editions.map((e) => [e.isbn13, e.languageCode, e.format, e.publisher?.name, e.isDefault])).toEqual([
      ['9780141036144', 'en', 'PAPERBACK', 'Penguin', true],
      [null, 'ur', 'HARDCOVER', undefined, false],
    ]);
    expect(await db.contributor.count({ where: { name: 'James Clear' } })).toBe(1);
    // Penguin both publishes and supplies its edition: one supplier, tied to the publisher. Kitab Ghar only supplies.
    const [penguin, urdu] = book.editions;
    expect(penguin!.supplier).toMatchObject({ name: 'Penguin', publisherId: penguin!.publisherId });
    expect(urdu!.supplier).toMatchObject({ name: 'Kitab Ghar', publisherId: null });
    // Never on the store.
    expect(JSON.stringify((await app.inject({ url: '/api/v1/works/1984' })).json())).not.toMatch(
      /supplier|Kitab Ghar/i,
    );

    const store = (await app.inject({ url: '/api/v1/works/1984' })).json();
    expect(store.editions).toHaveLength(2);
    const categories = (await app.inject({ url: '/api/v1/categories' })).json();
    expect(categories.categories[0].workCount).toBe(2);
  });

  it('can run the same file again: what it saved is now matched, not added twice', async () => {
    await send(csv, true);
    const again = await send(csv, true);
    expect(again.counts).toMatchObject({ book: 0, edition: 0, update: 0, unchanged: 3 });
    expect(await db.work.count()).toBe(2);
    expect(await db.edition.count()).toBe(3);
  });

  it("changes an edition's supplier, finding a supplier by its name whatever the case", async () => {
    const liberty = await db.supplier.create({ data: { name: 'Liberty Books' } });
    const report = await send(file('9780735211292,,,,,,,,,,,LIBERTY books'), true);
    expect(report.rows[0]).toMatchObject({ action: 'update', messages: ['Supplier none → LIBERTY books'] });
    expect(await db.edition.findUniqueOrThrow({ where: { isbn13: '9780735211292' } })).toMatchObject({
      supplierId: liberty.id,
      stockQty: 12,
    });
    expect(await db.supplier.count()).toBe(1);
  });

  it('saves one person once when the row names them by two of their spellings', async () => {
    await db.contributor.update({ where: { slug: 'james-clear' }, data: { aliases: ['J. Clear'] } });
    const report = await send(
      file(',Tiny Changes,,James Clear; J. Clear,English,Paperback,,500,,,fiction,Sample Press'),
      true,
    );
    expect(report.applied).toBe(true);
    const book = await db.work.findUniqueOrThrow({ where: { slug: 'tiny-changes' }, include: { contributors: true } });
    expect(book.contributors).toHaveLength(1);
  });

  it('says the catalog changed when another save took a value while the file was being imported', async () => {
    const { rows } = readImport(file('9780141036144,1984,,George Orwell,,,,650,,,fiction,Sample Press'));
    const snapshot = await loadSnapshot(db, rows);
    const plan = planImport(rows, snapshot);
    // Meanwhile, someone adds that ISBN in the editor.
    const work = await db.work.findFirstOrThrow();
    await db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: '1984',
        languageCode: 'en',
        format: 'HARDCOVER',
        pricePaisa: 100,
        isbn13: '9780141036144',
      },
    });
    await expect(applyImport(db, plan, snapshot)).rejects.toMatchObject({
      statusCode: 409,
      code: 'CATALOG_CHANGED',
      message: 'The catalog changed while this file was being imported. Check the file again.',
    });
    expect(await db.contributor.count({ where: { name: 'George Orwell' } })).toBe(0);
  });

  it('never saves a file with errors, and says which rows to fix', async () => {
    const report = await send(
      file('9780141036144,1984,,George Orwell,,,,650,,,,Sample Press', '123,Bad,,,,,,500,,,,'),
      true,
    );
    expect(report.applied).toBe(false);
    expect(report.problems).toEqual(['Fix the rows marked as errors, then check the file again.']);
    expect(report.rows[1]).toMatchObject({
      line: 3,
      action: 'error',
      messages: ['ISBN: not a valid ISBN-10 or ISBN-13'],
    });
    expect(await db.work.count()).toBe(1);
  });

  it('says what is wrong with a file it can’t read', async () => {
    const report = await send('name of book,cost\nX,500', true);
    expect(report).toMatchObject({
      applied: false,
      problems: ['The first row must name the columns, with at least Title or ISBN. Start from the template.'],
      rows: [],
    });
  });

  it('is for staff only', async () => {
    expect((await browserFor(app)('POST', URL, { csv: file() })).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await shopper('POST', URL, { csv: file() })).statusCode).toBe(401);
    expect((await staff('POST', URL, { csv: file() }, { origin: 'https://evil.example' })).statusCode).toBe(403);
  });
});
