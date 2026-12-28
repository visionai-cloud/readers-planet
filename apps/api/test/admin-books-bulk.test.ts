import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { BulkWorksResult } from '@rp/shared/catalog-admin';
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

const URL = '/api/v1/admin/catalog/works/bulk';
let staff: Browser;
let fiction: { id: string };
let history: { id: string };
let poetry: { id: string };
let underHidden: { id: string };

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  const category = (slug: string, name: string) => db.category.create({ data: { slug, path: slug, depth: 0, name } });
  fiction = await category('fiction', 'Fiction');
  history = await category('history', 'History');
  poetry = await category('poetry', 'Poetry');
  // Shown itself, but under a hidden category: the store doesn't show it.
  const archive = await db.category.create({
    data: { slug: 'archive', path: 'archive', depth: 0, name: 'Archive', isActive: false },
  });
  underHidden = await db.category.create({
    data: { slug: 'old', path: 'archive/old', depth: 1, name: 'Old', parentId: archive.id },
  });
  staff = await enrolledStaff(app, db);
});

/** A book with its categories (`primary` first, then extras) and, unless `edition: false`, an edition on sale. */
async function book(
  slug: string,
  {
    categories = [fiction.id],
    isActive = true,
    edition = true,
  }: { categories?: string[]; isActive?: boolean; edition?: boolean } = {},
) {
  const work = await db.work.create({
    data: {
      slug,
      title: slug,
      originalLanguage: 'en',
      isActive,
      categories: { create: categories.map((categoryId, i) => ({ categoryId, isPrimary: i === 0 })) },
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
const bulk = async (body: object) => {
  const res = await staff('POST', URL, body);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as BulkWorksResult;
};
const categoriesOf = async (workId: string) =>
  (
    await db.workCategory.findMany({
      where: { workId },
      orderBy: [{ isPrimary: 'desc' }, { category: { path: 'asc' } }],
      include: { category: { select: { slug: true } } },
    })
  ).map((c) => (c.isPrimary ? `*${c.category.slug}` : c.category.slug));

describe('changing several books at once', () => {
  it('is for staff only, and says what is missing', async () => {
    const a = await book('a');
    const body = { ids: [a.id], action: 'hide' };
    expect((await browserFor(app)('POST', URL, body)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('POST', URL, body)).statusCode).toBe(401);
    const missing = await staff('POST', URL, { ids: [a.id], action: 'move' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.issues).toEqual([{ path: 'body.categoryId', message: 'Choose a category' }]);
    const noSuch = await staff('POST', URL, {
      ids: [a.id],
      action: 'add',
      categoryId: '00000000-0000-4000-8000-000000000000',
    });
    expect(noSuch.statusCode).toBe(400);
    expect(noSuch.json().error.issues).toEqual([{ path: 'body.categoryId', message: 'This category does not exist' }]);
    expect((await db.work.findUniqueOrThrow({ where: { id: a.id } })).isActive).toBe(true);
  });

  it('hides books, and shows them, counting those already so and those that still can’t appear', async () => {
    const a = await book('a');
    const b = await book('b', { isActive: false });
    const noCategory = await book('no-category', { categories: [], isActive: false });
    const noEdition = await book('no-edition', { isActive: false, edition: false });

    expect(await bulk({ ids: [a.id, b.id], action: 'hide' })).toEqual({
      changed: 1,
      unchanged: 1,
      missing: 0,
      offStore: 0,
      full: 0,
      noEditions: 0,
    });
    expect(await db.work.count({ where: { isActive: true } })).toBe(0);

    expect(await bulk({ ids: [a.id, b.id, noCategory.id, noEdition.id], action: 'show' })).toEqual({
      changed: 4,
      unchanged: 0,
      missing: 0,
      offStore: 2,
      full: 0,
      noEditions: 0,
    });
    expect(await db.work.count({ where: { isActive: true } })).toBe(4);
  });

  it('moves books to a category: it becomes their main one, the old main goes, extras stay', async () => {
    const a = await book('a', { categories: [fiction.id, poetry.id] });
    const b = await book('b', { categories: [poetry.id, history.id] });
    const c = await book('c', { categories: [history.id] });
    const none = await book('none', { categories: [] });

    expect(await bulk({ ids: [a.id, b.id, c.id, none.id], action: 'move', categoryId: history.id })).toEqual({
      changed: 3,
      unchanged: 1,
      missing: 0,
      offStore: 0,
      full: 0,
      noEditions: 0,
    });
    expect(await categoriesOf(a.id)).toEqual(['*history', 'poetry']);
    // History was an extra: it is the main one now, and Poetry (the old main) is gone.
    expect(await categoriesOf(b.id)).toEqual(['*history']);
    expect(await categoriesOf(c.id)).toEqual(['*history']);
    expect(await categoriesOf(none.id)).toEqual(['*history']);
  });

  it('adds books to a category as an extra, the main one for a book with none', async () => {
    const a = await book('a');
    const b = await book('b', { categories: [fiction.id, poetry.id] });
    const none = await book('none', { categories: [] });

    expect(await bulk({ ids: [a.id, b.id, none.id], action: 'add', categoryId: poetry.id })).toEqual({
      changed: 2,
      unchanged: 1,
      missing: 0,
      offStore: 0,
      full: 0,
      noEditions: 0,
    });
    expect(await categoriesOf(a.id)).toEqual(['*fiction', 'poetry']);
    expect(await categoriesOf(b.id)).toEqual(['*fiction', 'poetry']);
    expect(await categoriesOf(none.id)).toEqual(['*poetry']);
  });

  it('adds no extra category to a book that has the most it takes (20), and says so', async () => {
    const extras = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        db.category.create({ data: { slug: `extra-${i}`, path: `extra-${i}`, depth: 0, name: `Extra ${i}` } }),
      ),
    );
    const full = await book('full', { categories: [fiction.id, ...extras.map((c) => c.id)] });
    const a = await book('a');
    expect(await bulk({ ids: [full.id, a.id], action: 'add', categoryId: poetry.id })).toEqual({
      changed: 1,
      unchanged: 0,
      missing: 0,
      offStore: 0,
      full: 1,
      noEditions: 0,
    });
    expect((await categoriesOf(full.id)).length).toBe(21);
  });

  it('says when books moved to a category the store doesn’t show can’t appear any more', async () => {
    const shown = await book('shown');
    const hidden = await book('hidden', { isActive: false });
    // A hidden book is off the store anyway: only the shown one counts.
    expect(await bulk({ ids: [shown.id, hidden.id], action: 'move', categoryId: underHidden.id })).toEqual({
      changed: 2,
      unchanged: 0,
      missing: 0,
      offStore: 1,
      full: 0,
      noEditions: 0,
    });
    // Added as an extra, the main category still shows it.
    const other = await book('other');
    expect((await bulk({ ids: [other.id], action: 'add', categoryId: underHidden.id })).offStore).toBe(0);
  });

  it('puts every edition of the books on sale, a percentage off rounded down to the rupee, and ends the sale', async () => {
    const atomic = await book('atomic-habits');
    const deep = await book('deep-work');
    // A second edition at Rs 1,095: 15% off is Rs 930.75, sold at Rs 930. Its own sale price is replaced.
    await db.edition.create({
      data: {
        workId: atomic.id,
        titleAsPrinted: 'atomic-habits',
        languageCode: 'ur',
        format: 'PAPERBACK',
        pricePaisa: 109_500,
        salePricePaisa: 99_900,
      },
    });
    const sales = async (workId: string) =>
      (await db.edition.findMany({ where: { workId }, orderBy: { pricePaisa: 'desc' } })).map((e) => e.salePricePaisa);

    expect(await bulk({ ids: [atomic.id, deep.id], action: 'sale', percent: 15 })).toEqual({
      changed: 2,
      unchanged: 0,
      missing: 0,
      offStore: 0,
      full: 0,
      noEditions: 0,
    });
    expect(await sales(atomic.id)).toEqual([93_000, 85_000]);
    expect(await sales(deep.id)).toEqual([85_000]);
    // The same again: nothing to change.
    expect(await bulk({ ids: [atomic.id, deep.id], action: 'sale', percent: 15 })).toMatchObject({
      changed: 0,
      unchanged: 2,
    });

    expect(await bulk({ ids: [atomic.id], action: 'end-sale' })).toMatchObject({ changed: 1, unchanged: 0 });
    expect(await sales(atomic.id)).toEqual([null, null]);
    expect(await sales(deep.id)).toEqual([85_000]);
    expect(await bulk({ ids: [atomic.id], action: 'end-sale' })).toMatchObject({ changed: 0, unchanged: 1 });
  });

  it('sets the stock of every edition of the books, a stock count set outright', async () => {
    const atomic = await book('atomic-habits');
    const deep = await book('deep-work');
    await db.edition.create({
      data: {
        workId: atomic.id,
        titleAsPrinted: 'atomic-habits',
        languageCode: 'ur',
        format: 'PAPERBACK',
        pricePaisa: 90_000,
        stockQty: 4,
      },
    });
    const stock = async (workId: string) =>
      (await db.edition.findMany({ where: { workId }, orderBy: { pricePaisa: 'desc' } })).map((e) => e.stockQty);

    expect(await bulk({ ids: [atomic.id, deep.id], action: 'stock', stockQty: 7 })).toEqual({
      changed: 2,
      unchanged: 0,
      missing: 0,
      offStore: 0,
      full: 0,
      noEditions: 0,
    });
    expect(await stock(atomic.id)).toEqual([7, 7]);
    expect(await stock(deep.id)).toEqual([7]);
    // Already so: nothing to change.
    expect(await bulk({ ids: [atomic.id, deep.id], action: 'stock', stockQty: 7 })).toMatchObject({
      changed: 0,
      unchanged: 2,
    });
    // None left.
    expect(await bulk({ ids: [deep.id], action: 'stock', stockQty: 0 })).toMatchObject({ changed: 1 });
    expect(await stock(deep.id)).toEqual([0]);
    expect(await stock(atomic.id)).toEqual([7, 7]);
  });

  it('counts books with no editions yet apart, not as already set', async () => {
    const atomic = await book('atomic-habits');
    const fresh = await book('fresh', { edition: false });
    expect(await bulk({ ids: [atomic.id, fresh.id], action: 'stock', stockQty: 5 })).toMatchObject({
      changed: 1,
      unchanged: 0,
      noEditions: 1,
    });
    expect(await bulk({ ids: [atomic.id, fresh.id], action: 'sale', percent: 10 })).toMatchObject({
      changed: 1,
      unchanged: 0,
      noEditions: 1,
    });
  });

  for (const change of [
    { action: 'stock', stockQty: 5 },
    { action: 'sale', percent: 10 },
  ]) {
    it(`waits behind an order holding an edition, never deadlocking with it (${change.action})`, async () => {
      // Ids chosen so book A's editions fall either side of book B's (A1 < B1 < A2), stored A1, A2, B1. Checkout locks
      // editions in id order: an order holding B1 takes A2 next.
      const A1 = '01940000-0000-7000-8000-000000000001';
      const B1 = '01940000-0000-7000-8000-000000000002';
      const A2 = '01940000-0000-7000-8000-000000000003';
      const a = await book('book-a', { edition: false });
      const b = await book('book-b', { edition: false });
      const edition = (id: string, workId: string) =>
        db.edition.create({
          data: { id, workId, titleAsPrinted: 'x', languageCode: 'en', format: 'PAPERBACK', pricePaisa: 100_000 },
        });
      await edition(A1, a.id);
      await edition(A2, a.id);
      await edition(B1, b.id);
      let answer: ReturnType<typeof staff> | undefined;
      await db.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT 1 FROM "Edition" WHERE id = ${B1}::uuid FOR UPDATE`;
          answer = staff('POST', URL, { ids: [a.id, b.id], ...change });
          await expect
            .poll(
              async () =>
                (
                  await db.$queryRaw<{ n: number }[]>`
                    SELECT count(*)::int AS n FROM pg_stat_activity
                    WHERE wait_event_type = 'Lock' AND datname = current_database()`
                )[0]!.n,
              { timeout: 8_000 },
            )
            .toBeGreaterThan(0);
          // The order goes on to its next edition: free, as the change waits its turn at B1.
          await tx.$queryRaw`SELECT 1 FROM "Edition" WHERE id = ${A2}::uuid FOR UPDATE`;
        },
        { timeout: 15_000 },
      );
      expect((await answer!).statusCode).toBe(200);
      expect((await db.edition.findMany({ where: { workId: { in: [a.id, b.id] } } })).length).toBe(3);
    });
  }

  it('asks how many copies Set stock sets', async () => {
    const atomic = await book('atomic-habits');
    expect((await staff('POST', URL, { ids: [atomic.id], action: 'stock' })).statusCode).toBe(400);
    expect((await staff('POST', URL, { ids: [atomic.id], action: 'stock', stockQty: -1 })).statusCode).toBe(400);
  });

  it('asks how much off a sale is', async () => {
    const atomic = await book('atomic-habits');
    const res = await staff('POST', URL, { ids: [atomic.id], action: 'sale' });
    expect(res.statusCode).toBe(400);
    expect((await staff('POST', URL, { ids: [atomic.id], action: 'sale', percent: 95 })).statusCode).toBe(400);
  });

  it('counts a book deleted meanwhile, and changes the rest', async () => {
    const a = await book('a');
    const gone = await book('gone');
    await db.edition.deleteMany({ where: { workId: gone.id } });
    await db.work.delete({ where: { id: gone.id } });
    expect(await bulk({ ids: [a.id, gone.id], action: 'hide' })).toEqual({
      changed: 1,
      unchanged: 0,
      missing: 1,
      offStore: 0,
      full: 0,
      noEditions: 0,
    });
  });
});
