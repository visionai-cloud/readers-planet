import { createPrismaClient } from '@rp/db';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { TEST_AUTH } from './test-env';
import { loadCatalogFixtures } from './catalog-fixtures';
import { enrolledStaff, signedUpCustomer } from './session';

// Public catalog routes. CLAUDE.md asks for no-login, customer and admin cases on every route; sign-in arrives in
// Phase 3 (Better Auth), so only the no-login case can run today. The other two are marked below as todo.
const db = createPrismaClient(inject('databaseUrl'));
const app = buildApp({ db, logLevel: 'silent', version: 'test', auth: TEST_AUTH });
let fx: Awaited<ReturnType<typeof loadCatalogFixtures>>;
beforeAll(async () => {
  fx = await loadCatalogFixtures(db);
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const get = async (url: string) => {
  const res = await app.inject({ method: 'GET', url });
  return { status: res.statusCode, body: res.json(), headers: res.headers };
};
const slugs = (body: { items: { slug: string }[] }) => body.items.map((i) => i.slug);

describe('signed-in shoppers and staff (Phase 3)', () => {
  it.todo('a signed-in customer gets the same public catalog responses');
  it.todo('an admin gets the same public catalog responses (hidden items stay hidden here; staff use admin routes)');
});

describe('GET /api/v1/categories', () => {
  it('returns the active tree with counts of works that have a live edition, each work counted once', async () => {
    const { status, body, headers } = await get('/api/v1/categories');
    expect(status).toBe(200);
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(body.categories).toEqual([
      {
        path: 'fiction',
        name: 'Fiction',
        nameUr: null,
        workCount: 3,
        children: [
          { path: 'fiction/classics', name: 'Classics', nameUr: null, workCount: 2, children: [] },
          { path: 'fiction/thrillers', name: 'Thrillers', nameUr: null, workCount: 1, children: [] },
        ],
      },
      {
        path: 'urdu-books',
        name: 'Urdu books',
        nameUr: 'اردو کتب',
        workCount: 2,
        children: [{ path: 'urdu-books/novels', name: 'Novels', nameUr: null, workCount: 2, children: [] }],
      },
    ]);
  });
});

describe('GET /api/v1/works', () => {
  it('lists a category and its subcategories, newest first, with category details', async () => {
    const { status, body } = await get('/api/v1/works?category=fiction');
    expect(status).toBe(200);
    expect(slugs(body)).toEqual(['the-thriller', 'peer-e-kamil', 'atomic-habits']);
    expect(body.total).toBe(3);
    expect(body.page).toBe(1);
    expect(body.pageCount).toBe(1);
    expect(body.category).toEqual({
      path: 'fiction',
      name: 'Fiction',
      nameUr: null,
      breadcrumb: [{ path: 'fiction', name: 'Fiction' }],
      children: [
        { path: 'fiction/classics', name: 'Classics', nameUr: null, workCount: 2 },
        { path: 'fiction/thrillers', name: 'Thrillers', nameUr: null, workCount: 1 },
      ],
    });
  });

  it('never lists inactive works, works without a live edition, or hidden categories', async () => {
    const { body } = await get('/api/v1/works?pageSize=48');
    expect(slugs(body)).not.toContain('inactive-book');
    expect(slugs(body)).not.toContain('no-live-editions');
    expect(slugs(body)).not.toContain('hidden-only');
    expect((await get('/api/v1/works?category=hidden')).status).toBe(404);
  });

  it('shows each work with its authors and default edition: one price line, availability', async () => {
    const { body } = await get('/api/v1/works?category=fiction/classics');
    const atomic = body.items.find((i: { slug: string }) => i.slug === 'atomic-habits');
    expect(atomic).toEqual({
      slug: 'atomic-habits',
      title: 'Atomic Habits',
      titleUr: null,
      authors: [{ slug: 'james-clear', name: 'James Clear' }],
      editionCount: 3,
      rating: null,
      edition: {
        id: fx.editions.e1.id,
        format: 'PAPERBACK',
        languageCode: 'en',
        coverPath: null,
        price: { pricePaisa: 109_500, wasPaisa: 146_000, percentOff: 25 },
        availability: { state: 'in_stock', canBuy: true },
      },
    });
    const peer = body.items.find((i: { slug: string }) => i.slug === 'peer-e-kamil');
    expect(peer.edition.availability).toEqual({ state: 'preorder', canBuy: true, releaseDate: '2027-02-01' });
  });

  it('shows the edition that matches the filters when the default one does not', async () => {
    const hardcover = await get('/api/v1/works?format=HARDCOVER');
    expect(slugs(hardcover.body)).toEqual(['atomic-habits']);
    expect(hardcover.body.items[0].edition).toMatchObject({
      id: fx.editions.e3.id,
      availability: { state: 'on_order', etaDays: 21 },
    });

    const cheap = await get('/api/v1/works?priceMax=100000&sort=price_asc');
    expect(slugs(cheap.body)).toEqual(['atomic-habits-urdu', 'atomic-habits']);
    expect(cheap.body.items[1].edition.id).toBe(fx.editions.e2.id);
  });

  it('shows a buyable edition before a default one that cannot be bought, on cards and the book page', async () => {
    // the-thriller's only (default) edition is out of print; add an in-stock paperback.
    const w = await db.work.findUniqueOrThrow({ where: { slug: 'the-thriller' } });
    const buyable = await db.edition.create({
      data: {
        workId: w.id,
        titleAsPrinted: 'x',
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa: 200_000,
        stockQty: 2,
      },
    });
    try {
      const card = (await get('/api/v1/works?category=fiction/thrillers')).body.items[0];
      expect(card.edition).toMatchObject({ id: buyable.id, availability: { state: 'in_stock', canBuy: true } });
      const page = (await get('/api/v1/works/the-thriller')).body;
      expect(page.editions.map((e: { id: string }) => e.id)).toEqual([buyable.id, fx.editions.e6.id]);
    } finally {
      await db.edition.delete({ where: { id: buyable.id } });
    }
  });

  it('filters by language, publisher and author', async () => {
    expect(slugs((await get('/api/v1/works?category=fiction&language=ur')).body)).toEqual(['peer-e-kamil']);
    expect(slugs((await get('/api/v1/works?publisher=pub-urdu')).body)).toEqual(['peer-e-kamil', 'atomic-habits-urdu']);
    expect(slugs((await get('/api/v1/works?author=james-clear')).body)).toEqual([
      'atomic-habits-urdu',
      'atomic-habits',
    ]);
  });

  it('filters availability exactly as availabilityOf() labels each edition', async () => {
    for (const state of ['in_stock', 'on_order', 'preorder', 'out_of_stock']) {
      const { body } = await get(`/api/v1/works?availability=${state}&pageSize=48`);
      expect(body.items.length, state).toBeGreaterThan(0);
      for (const item of body.items) expect(item.edition.availability.state, `${state}: ${item.slug}`).toBe(state);
    }
  });

  it('counts each filter value as if that filter were not applied, so shoppers can widen their choice', async () => {
    const { body } = await get('/api/v1/works?category=fiction&language=ur');
    expect(body.facets.language).toEqual([
      { value: 'en', count: 2 },
      { value: 'ur', count: 1 },
    ]);
    expect(body.facets.format).toEqual([{ value: 'PAPERBACK', count: 1 }]);
    expect(body.facets.publisher).toEqual([{ value: 'pub-urdu', label: 'Urdu Publisher', count: 1 }]);
    expect(body.facets.availability).toEqual([{ value: 'preorder', count: 1 }]);
    // On sale: counted under every filter set (Peer-e-Kamil isn't on sale).
    expect(body.facets.onSale).toBe(0);
  });

  it('filters by authors, any of them, and counts each author under the other filters', async () => {
    const all = (await get('/api/v1/works?pageSize=48')).body;
    expect(all.facets.author).toContainEqual({ value: 'james-clear', label: 'James Clear', count: 2 });
    const clear = (await get('/api/v1/works?authors=james-clear')).body;
    expect(slugs(clear).sort()).toEqual(['atomic-habits', 'atomic-habits-urdu']);
    // Their counts stay as if no author were picked, so another can be added.
    expect(clear.facets.author).toEqual(all.facets.author);
    const two = (await get('/api/v1/works?authors=james-clear,umera-ahmed')).body;
    expect(slugs(two).sort()).toEqual(['atomic-habits', 'atomic-habits-urdu', 'peer-e-kamil']);
    // Other facets count only those authors' books.
    expect((await get('/api/v1/works?authors=umera-ahmed')).body.facets.language).toEqual([{ value: 'ur', count: 1 }]);
    expect((await get('/api/v1/works?authors=Not_A_Slug')).status).toBe(400);
  });

  it('filters by Goodreads rating, N stars and up, counting each step under the other filters', async () => {
    const rate = (slug: string, goodreadsRating: number | null, goodreadsCount: number | null) =>
      db.work.update({ where: { slug }, data: { goodreadsRating, goodreadsCount } });
    try {
      // Typed by staff: Atomic Habits 4.32 (1,200 ratings), Peer-e-Kamil 3.95, The Thriller 2.80; the Urdu translation
      // has none.
      await rate('atomic-habits', 432, 1200);
      await rate('peer-e-kamil', 395, 300);
      await rate('the-thriller', 280, 40);
      const all = (await get('/api/v1/works?pageSize=48')).body;
      expect(all.facets.rating).toEqual([
        { value: '4', count: 1 },
        { value: '3', count: 2 },
      ]);
      const four = (await get('/api/v1/works?rating=4')).body;
      expect(slugs(four)).toEqual(['atomic-habits']);
      // Counted as if no rating were picked, so 3 stars and up stays offered.
      expect(four.facets.rating).toEqual(all.facets.rating);
      const three = (await get('/api/v1/works?rating=3')).body;
      expect(slugs(three).sort()).toEqual(['atomic-habits', 'peer-e-kamil']);
      // The other filters count only the rated books.
      expect(three.facets.language).toEqual([
        { value: 'en', count: 1 },
        { value: 'ur', count: 1 },
      ]);
      // And the rating counts follow the other filters.
      expect((await get('/api/v1/works?language=ur')).body.facets.rating).toEqual([{ value: '3', count: 1 }]);
      // A rating without its count shows on no card, so it filters nothing in.
      await rate('the-thriller', 450, null);
      expect(slugs((await get('/api/v1/works?rating=4')).body)).toEqual(['atomic-habits']);
      expect((await get('/api/v1/works?rating=5')).status).toBe(400);
    } finally {
      for (const slug of ['atomic-habits', 'peer-e-kamil', 'the-thriller']) await rate(slug, null, null);
    }
    // No ratings at all: no steps to offer.
    expect((await get('/api/v1/works?pageSize=48')).body.facets.rating).toEqual([]);
  });

  it('lists the 30 authors with the most books, plus any picked, and none on an author’s own page', async () => {
    const thriller = await db.work.findUniqueOrThrow({ where: { slug: 'the-thriller' } });
    const many = await Promise.all(
      Array.from({ length: 32 }, (_, i) =>
        db.contributor.create({ data: { slug: `zz-author-${i + 10}`, name: `Zz Author ${i + 10}` } }),
      ),
    );
    try {
      await db.workContributor.createMany({
        data: many.map((c) => ({ workId: thriller.id, contributorId: c.id, role: 'AUTHOR' as const })),
      });
      const top = (await get('/api/v1/works?pageSize=48')).body.facets.author as { value: string; count: number }[];
      expect(top).toHaveLength(30);
      expect(top[0]).toMatchObject({ value: 'james-clear', count: 2 });
      expect(top.some((a) => a.value === 'zz-author-41')).toBe(false);
      const picked = (await get('/api/v1/works?pageSize=48&authors=zz-author-41')).body.facets.author;
      expect(picked).toHaveLength(31);
      expect(picked).toContainEqual({ value: 'zz-author-41', label: 'Zz Author 41', count: 1 });
      expect((await get('/api/v1/works?author=james-clear')).body.facets.author).toEqual([]);
    } finally {
      await db.workContributor.deleteMany({ where: { contributorId: { in: many.map((c) => c.id) } } });
      await db.contributor.deleteMany({ where: { id: { in: many.map((c) => c.id) } } });
    }
  });

  it('counts the books on sale, for the On sale filter', async () => {
    expect((await get('/api/v1/works?category=fiction')).body.facets.onSale).toBe(1);
    const sale = (await get('/api/v1/works?category=fiction&sale=true')).body;
    expect(sale).toMatchObject({ total: 1, facets: { onSale: 1 } });
    expect(slugs(sale)).toEqual(['atomic-habits']);
  });

  it('sorts by price, title and bestselling', async () => {
    expect(slugs((await get('/api/v1/works?category=fiction&sort=price_asc')).body)).toEqual([
      'atomic-habits',
      'peer-e-kamil',
      'the-thriller',
    ]);
    expect(slugs((await get('/api/v1/works?category=fiction&sort=price_desc')).body)).toEqual([
      'the-thriller',
      'peer-e-kamil',
      'atomic-habits',
    ]);
    expect(slugs((await get('/api/v1/works?category=fiction&sort=title')).body)).toEqual([
      'atomic-habits',
      'peer-e-kamil',
      'the-thriller',
    ]);
    expect(slugs((await get('/api/v1/works?category=fiction&sort=bestselling')).body)[0]).toBe('peer-e-kamil');
  });

  it('returns 404 past the last page, so search engines never index empty pages', async () => {
    expect((await get('/api/v1/works?category=fiction&page=2')).status).toBe(404);
    // An empty first page is a real answer ("no books match"), not a missing page.
    const none = await get('/api/v1/works?category=fiction&priceMax=1');
    expect(none.status).toBe(200);
    expect(none.body).toMatchObject({ items: [], total: 0, pageCount: 0 });
  });

  it('can skip filter counts for shelves that only need a few books', async () => {
    const { body } = await get('/api/v1/works?sort=newest&pageSize=2&facets=false');
    expect(body.items).toHaveLength(2);
    expect(body.facets).toBeNull();
    expect(body.total).toBe(4);
  });

  it('pages through results', async () => {
    const { body } = await get('/api/v1/works?category=fiction&pageSize=2&page=2');
    expect(slugs(body)).toEqual(['atomic-habits']);
    expect(body).toMatchObject({ total: 3, page: 2, pageSize: 2, pageCount: 2 });
  });

  it('lists only books on sale, below their normal price, with sale=true (the High discounts link)', async () => {
    const { body } = await get('/api/v1/works?sale=true');
    expect(slugs(body)).toEqual(['atomic-habits']);
    expect((await get('/api/v1/works?sale=maybe')).status).toBe(400);
  });

  it('rejects invalid queries and unknown categories', async () => {
    expect((await get('/api/v1/works?sort=random')).status).toBe(400);
    expect((await get('/api/v1/works?pageSize=100')).status).toBe(400);
    expect((await get('/api/v1/works?priceMin=500&priceMax=100')).status).toBe(400);
    const missing = await get('/api/v1/works?category=nope');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });
});

describe('GET /api/v1/works/:slug', () => {
  it('returns every edition, the linked translation, contributors, breadcrumb and series', async () => {
    const { status, body, headers } = await get('/api/v1/works/atomic-habits');
    expect(status).toBe(200);
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(body).toMatchObject({
      slug: 'atomic-habits',
      title: 'Atomic Habits',
      originalLanguage: 'en',
      contributors: [{ slug: 'james-clear', name: 'James Clear', role: 'AUTHOR' }],
      breadcrumb: [
        { path: 'fiction', name: 'Fiction' },
        { path: 'fiction/classics', name: 'Classics' },
      ],
      series: [{ slug: 'habits', name: 'Habits', position: 1 }],
      original: null,
    });
    // Buyable first (in stock, then the orderable hardcover), then the cheaper paperback that is out of stock.
    expect(body.editions.map((e: { id: string }) => e.id)).toEqual([
      fx.editions.e1.id,
      fx.editions.e3.id,
      fx.editions.e2.id,
    ]);
    expect(body.editions[0]).toMatchObject({
      isDefault: true,
      publisher: { slug: 'pub-a', name: 'Publisher A' },
      price: { pricePaisa: 109_500, wasPaisa: 146_000, percentOff: 25 },
      availability: { state: 'in_stock', canBuy: true },
    });
    expect(body.translations).toEqual([
      {
        slug: 'atomic-habits-urdu',
        title: 'Atomic Habits (Urdu)',
        titleUr: 'ایٹمی عادتیں',
        originalLanguage: 'ur',
        relationType: 'TRANSLATION',
        editions: [
          {
            id: fx.editions.e4.id,
            format: 'PAPERBACK',
            languageCode: 'ur',
            publisher: { slug: 'pub-urdu', name: 'Urdu Publisher' },
            price: { pricePaisa: 85_000 },
            availability: { state: 'in_stock', canBuy: true },
          },
        ],
      },
    ]);
  });

  it('links a translation back to its original and lists edition contributors such as the translator', async () => {
    const { body } = await get('/api/v1/works/atomic-habits-urdu');
    expect(body.original).toMatchObject({ slug: 'atomic-habits', title: 'Atomic Habits', originalLanguage: 'en' });
    expect(body.editions[0].contributors).toEqual([{ slug: 'translator-x', name: 'Translator X', role: 'TRANSLATOR' }]);
  });

  it('returns 404 for unknown or inactive works, and for works only in hidden categories', async () => {
    expect((await get('/api/v1/works/no-such-book')).status).toBe(404);
    expect((await get('/api/v1/works/inactive-book')).status).toBe(404);
    // Hiding a category must hide its books at their own URLs too, not just in listings.
    expect((await get('/api/v1/works/hidden-only')).status).toBe(404);
  });

  it('falls back to the first visible category by path when the primary one is hidden, every time', async () => {
    const w = await db.work.create({
      data: { slug: 'fallback-crumbs', title: 'Fallback Crumbs', originalLanguage: 'en' },
    });
    try {
      await db.edition.create({
        data: {
          workId: w.id,
          titleAsPrinted: 'x',
          languageCode: 'en',
          format: 'PAPERBACK',
          pricePaisa: 100_000,
          stockQty: 1,
          isDefault: true,
        },
      });
      // Linked in reverse path order, so a result in insertion order would put thrillers first.
      await db.workCategory.create({ data: { workId: w.id, categoryId: fx.categories.hidden.id, isPrimary: true } });
      await db.workCategory.create({ data: { workId: w.id, categoryId: fx.categories.thrillers.id } });
      await db.workCategory.create({ data: { workId: w.id, categoryId: fx.categories.classics.id } });
      const { body } = await get('/api/v1/works/fallback-crumbs');
      expect(body.breadcrumb.map((b: { path: string }) => b.path)).toEqual(['fiction', 'fiction/classics']);
      expect(body.categories.map((c: { path: string }) => c.path)).toEqual(['fiction/classics', 'fiction/thrillers']);
    } finally {
      // Editions are protected from cascading deletes (orders keep them), so remove them first.
      await db.edition.deleteMany({ where: { workId: w.id } });
      await db.work.delete({ where: { id: w.id } });
    }
  });
});

describe('GET /api/v1/cards', () => {
  const cards = (slugs: string) =>
    app.inject({ method: 'GET', url: `/api/v1/cards?slugs=${encodeURIComponent(slugs)}` });

  it('gives the cards for these books, in the order asked, leaving out any shoppers can’t see', async () => {
    const res = await cards('peer-e-kamil,inactive-book,atomic-habits,no-such-book,hidden-only,peer-e-kamil');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    const { items } = res.json() as { items: { slug: string; edition: { id: string } }[] };
    expect(items.map((c) => c.slug)).toEqual(['peer-e-kamil', 'atomic-habits']);
  });

  it('answers the same whoever asks: signed out, a customer or staff', async () => {
    const url = '/api/v1/cards?slugs=atomic-habits';
    const anonymous = (await app.inject({ method: 'GET', url })).json();
    const customer = await signedUpCustomer(app);
    const staff = await enrolledStaff(app, db);
    expect((await customer('GET', url)).json()).toEqual(anonymous);
    expect((await staff('GET', url)).json()).toEqual(anonymous);
  });

  it('takes at most 50 books, and ignores what isn’t a book address', async () => {
    const many = Array.from({ length: 60 }, (_, i) => `book-${i}`).join(',');
    expect((await cards(`${many},atomic-habits`)).json()).toEqual({ items: [] });
    expect((await cards('../admin,atomic-habits')).json().items.map((c: { slug: string }) => c.slug)).toEqual([
      'atomic-habits',
    ]);
    expect((await cards('')).json()).toEqual({ items: [] });
  });
});
