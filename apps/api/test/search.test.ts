import { createPrismaClient } from '@rp/db';
import { foldUrdu } from '@rp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { buildApp } from '../src/app';
import { TEST_AUTH } from './test-env';
import { loadCatalogFixtures } from './catalog-fixtures';

// Public routes; sign-in arrives in Phase 3, so only the no-login case runs (see catalog.test.ts).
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

/** A temporary visible book (in Fiction › Classics) by a new author; removeBook() undoes it. */
async function addBook(slug: string, title: string, authorSlug: string, authorName: string) {
  const work = await db.work.create({ data: { slug, title, originalLanguage: 'en' } });
  const edition = await db.edition.create({
    data: {
      workId: work.id,
      titleAsPrinted: title,
      languageCode: 'en',
      format: 'PAPERBACK',
      pricePaisa: 100_000,
      stockQty: 1,
      isDefault: true,
    },
  });
  const person = await db.contributor.create({ data: { slug: authorSlug, name: authorName } });
  await db.workContributor.create({ data: { workId: work.id, contributorId: person.id, role: 'AUTHOR' } });
  const category = await db.category.findUniqueOrThrow({ where: { path: 'fiction/classics' } });
  await db.workCategory.create({ data: { workId: work.id, categoryId: category.id, isPrimary: true } });
  return { workId: work.id, editionId: edition.id, contributorId: person.id };
}
async function removeBook(workId: string, editionId: string, contributorId: string) {
  await db.edition.delete({ where: { id: editionId } });
  await db.work.delete({ where: { id: workId } });
  await db.contributor.delete({ where: { id: contributorId } });
}

describe('GET /api/v1/works?q= (search)', () => {
  it('finds books by title, best match first', async () => {
    const { status, body } = await get('/api/v1/works?q=atomic%20habits');
    expect(status).toBe(200);
    expect(slugs(body)[0]).toBe('atomic-habits');
    expect(slugs(body)).toContain('atomic-habits-urdu');
  });

  it('tolerates a typo per word (word similarity 0.6 or closer, the pg_trgm default the indexes support)', async () => {
    expect(slugs((await get('/api/v1/works?q=atomc%20habits')).body)).toContain('atomic-habits');
    expect(slugs((await get('/api/v1/works?q=habbits')).body)).toContain('atomic-habits');
  });

  it('finds books by author name, Urdu name or another spelling of it', async () => {
    expect(slugs((await get('/api/v1/works?q=james%20clear')).body).sort()).toEqual([
      'atomic-habits',
      'atomic-habits-urdu',
    ]);
    expect(slugs((await get(`/api/v1/works?q=${encodeURIComponent('Umaira Ahmad')}`)).body)).toEqual(['peer-e-kamil']);
    expect(slugs((await get(`/api/v1/works?q=${encodeURIComponent('عمیرہ')}`)).body)).toEqual(['peer-e-kamil']);
  });

  it('finds Urdu titles typed without vowel marks or on an Arabic keyboard', async () => {
    // Stored as پیرِ کامل (with zer).
    for (const typed of ['پیر کامل', 'پير كامل', 'پیرِ کامل']) {
      expect(slugs((await get(`/api/v1/works?q=${encodeURIComponent(typed)}`)).body), typed).toEqual(['peer-e-kamil']);
    }
  });

  it("ranks a book found by its author's other spelling above books that only fuzzily match", async () => {
    const { workId, editionId, contributorId } = await addBook('ali-stories', 'Ali Stories', 'umair-ali', 'Umair Ali');
    try {
      const found = slugs((await get('/api/v1/works?q=umaira')).body);
      expect(found).toContain('ali-stories');
      expect(found[0]).toBe('peer-e-kamil');
      const authors = (await get('/api/v1/search/suggest?q=umaira')).body.authors.map((a: { slug: string }) => a.slug);
      expect(authors).toContain('umair-ali');
      expect(authors[0]).toBe('umera-ahmed');
    } finally {
      await removeBook(workId, editionId, contributorId);
    }
  });

  it('shows the edition whose ISBN was searched even when another edition matches too', async () => {
    const work = await db.work.create({
      data: { slug: 'collector', title: '9780306406157 Collector Notes', originalLanguage: 'en' },
    });
    const plain = await db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: 'x',
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa: 100_000,
        stockQty: 5,
        isDefault: true,
      },
    });
    const isbn = await db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: 'x',
        languageCode: 'en',
        format: 'HARDCOVER',
        pricePaisa: 200_000,
        isbn13: '9780306406157',
      },
    });
    await db.workCategory.create({
      data: {
        workId: work.id,
        categoryId: (await db.category.findUniqueOrThrow({ where: { path: 'fiction/classics' } })).id,
        isPrimary: true,
      },
    });
    try {
      // Typed without hyphens, the ISBN also matches the title text, so both editions match the search.
      const { body } = await get('/api/v1/works?q=9780306406157');
      expect(body.items[0].edition.id).toBe(isbn.id);
    } finally {
      await db.edition.deleteMany({ where: { id: { in: [plain.id, isbn.id] } } });
      await db.work.delete({ where: { id: work.id } });
    }
  });

  it('ignores deactivated editions: their ISBN, printed title or publisher never find the book', async () => {
    const atomic = await db.work.findUniqueOrThrow({ where: { slug: 'atomic-habits' } });
    const hidden = await db.edition.create({
      data: {
        workId: atomic.id,
        titleAsPrinted: 'Zebra Special Printing',
        languageCode: 'en',
        format: 'HARDCOVER',
        pricePaisa: 500_000,
        isbn13: '9780306406157',
        isActive: false,
      },
    });
    try {
      expect((await get('/api/v1/works?q=9780306406157')).body.items).toEqual([]);
      expect((await get('/api/v1/works?q=zebra%20special')).body.items).toEqual([]);
    } finally {
      await db.edition.delete({ where: { id: hidden.id } });
    }
  });

  it("shows the matching publisher's edition when searching by publisher", async () => {
    // Atomic Habits: Publisher A's paperback is in stock and the default; Publisher B's (e2) is out of stock.
    const { body } = await get('/api/v1/works?q=publisher%20b');
    expect(slugs(body)).toEqual(['atomic-habits']);
    expect(body.items[0].edition.id).toBe(fx.editions.e2.id);
  });

  it('finds books by Urdu title and by publisher', async () => {
    expect(slugs((await get(`/api/v1/works?q=${encodeURIComponent('پیرِ کامل')}`)).body)).toEqual(['peer-e-kamil']);
    expect(slugs((await get('/api/v1/works?q=urdu%20publisher')).body).sort()).toEqual([
      'atomic-habits-urdu',
      'peer-e-kamil',
    ]);
  });

  it('finds the exact edition by ISBN, with or without hyphens, and shows that edition', async () => {
    for (const isbn of ['9780735211292', '978-0-7352-1129-2']) {
      const { body } = await get(`/api/v1/works?q=${isbn}`);
      expect(slugs(body), isbn).toEqual(['atomic-habits']);
      expect(body.items[0].edition.id).toBe(fx.editions.e2.id);
    }
  });

  it('combines search with filters, and facets count within the search', async () => {
    const { body } = await get('/api/v1/works?q=atomic&language=ur');
    expect(slugs(body)).toEqual(['atomic-habits-urdu']);
    expect(body.facets.language).toEqual([
      { value: 'en', count: 1 },
      { value: 'ur', count: 1 },
    ]);
  });

  it('treats % and _ literally, and finds nothing for nonsense', async () => {
    expect((await get('/api/v1/works?q=%25%25')).body.items).toEqual([]);
    expect((await get('/api/v1/works?q=zzqqxxwv')).body.total).toBe(0);
  });

  it('rejects one-letter searches and relevance sorting without a search', async () => {
    expect((await get('/api/v1/works?q=a')).status).toBe(400);
    expect((await get('/api/v1/works?sort=relevance')).status).toBe(400);
  });

  it('never returns hidden books', async () => {
    expect(slugs((await get('/api/v1/works?q=hidden')).body)).toEqual([]);
    expect(slugs((await get('/api/v1/works?q=inactive')).body)).toEqual([]);
  });
});

describe('Urdu folding', () => {
  it('folds the same in the database (app.urdu_fold) as in the app (foldUrdu)', async () => {
    const samples = [
      'پیرِ کامِل',
      'پير كامل',
      'مُحَمَّد',
      'اللّٰہ',
      'کــتاب',
      'ي ى ك ه أ إ ۂ ۓ',
      '  Atomic   HABITS ',
      'عمیرہ احمد',
      'ۖۗ آخر',
      '\tپیر کامل\n',
      '\u00A0پیر\u00A0\u00A0کامل ',
      'ک\u06CC\u0654ی',
      'ک\u0626ی',
    ];
    for (const text of samples) {
      const [row] = await db.$queryRaw<{ folded: string }[]>`SELECT app.urdu_fold(${text}::text) AS folded`;
      expect(row!.folded, text).toBe(foldUrdu(text));
    }
  });
});

describe('GET /api/v1/search/suggest', () => {
  it('suggests a few books and matching authors while typing', async () => {
    const { status, body, headers } = await get('/api/v1/search/suggest?q=atom');
    expect(status).toBe(200);
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(body.works.map((w: { slug: string }) => w.slug)).toEqual(
      expect.arrayContaining(['atomic-habits', 'atomic-habits-urdu']),
    );
    expect(body.works[0]).toMatchObject({
      slug: 'atomic-habits',
      title: 'Atomic Habits',
      authors: [{ slug: 'james-clear', name: 'James Clear' }],
    });
    expect(body.works[0].edition).toMatchObject({
      price: { pricePaisa: 109_500 },
      availability: { state: 'in_stock' },
    });
    expect(body.authors).toEqual([]);
  });

  it('suggests authors with their number of visible books', async () => {
    const { body } = await get('/api/v1/search/suggest?q=clear');
    expect(body.authors).toEqual([{ slug: 'james-clear', name: 'James Clear', nameUr: null, workCount: 2 }]);
  });

  it('rejects searches shorter than 2 characters', async () => {
    expect((await get('/api/v1/search/suggest?q=a')).status).toBe(400);
  });
});

describe('GET /api/v1/contributors (Authors A–Z)', () => {
  it('lists each author with a visible book once, by name, with their book count; not foreword writers', async () => {
    const atomic = await db.work.findUniqueOrThrow({ where: { slug: 'atomic-habits' } });
    const writer = await db.contributor.create({ data: { slug: 'foreword-writer-az', name: 'Aaron Foreword' } });
    await db.workContributor.create({ data: { workId: atomic.id, contributorId: writer.id, role: 'FOREWORD' } });
    await db.contributor.update({ where: { slug: 'james-clear' }, data: { photoPath: 'contributors/jc/photo.jpg' } });
    try {
      const { status, body, headers } = await get('/api/v1/contributors');
      expect(status).toBe(200);
      expect(headers['cache-control']).toBe('public, max-age=60');
      const authors = body.authors as { slug: string; name: string; workCount: number }[];
      expect(authors.map((a) => a.slug)).not.toContain('foreword-writer-az');
      // Their photo, for the face beside the name; null without one.
      expect(authors.find((a) => a.slug === 'james-clear')).toMatchObject({
        name: 'James Clear',
        workCount: 2,
        photoPath: 'contributors/jc/photo.jpg',
      });
      expect(authors.find((a) => a.slug === 'umera-ahmed')).toMatchObject({ photoPath: null });
      const names = authors.map((a) => a.name.toLowerCase());
      expect(names).toEqual([...names].sort());
    } finally {
      await db.contributor.update({ where: { slug: 'james-clear' }, data: { photoPath: null } });
      await db.workContributor.deleteMany({ where: { contributorId: writer.id } });
      await db.contributor.delete({ where: { id: writer.id } });
    }
  });
});

describe('GET /api/v1/contributors/:slug', () => {
  it('treats only the AUTHOR role as an author: foreword writers get no page, suggestion or author filter', async () => {
    const atomic = await db.work.findUniqueOrThrow({ where: { slug: 'atomic-habits' } });
    const writer = await db.contributor.create({ data: { slug: 'foreword-writer', name: 'Foreword Writer' } });
    await db.workContributor.create({ data: { workId: atomic.id, contributorId: writer.id, role: 'FOREWORD' } });
    try {
      expect((await get('/api/v1/contributors/foreword-writer')).status).toBe(404);
      expect((await get('/api/v1/search/suggest?q=foreword%20writer')).body.authors).toEqual([]);
      expect((await get('/api/v1/works?author=foreword-writer')).body.total).toBe(0);
      // Searching their name still finds the book they contributed to.
      expect(slugs((await get('/api/v1/works?q=foreword%20writer')).body)).toEqual(['atomic-habits']);
    } finally {
      await db.workContributor.deleteMany({ where: { contributorId: writer.id } });
      await db.contributor.delete({ where: { id: writer.id } });
    }
  });

  it("returns the author's profile, number of visible books and editions, and series in reading order", async () => {
    const { status, body, headers } = await get('/api/v1/contributors/james-clear');
    expect(status).toBe(200);
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(body).toEqual({
      slug: 'james-clear',
      name: 'James Clear',
      nameUr: null,
      bio: null,
      tagline: null,
      photoPath: null,
      workCount: 2,
      // Atomic Habits is on sale in English, the translation in Urdu: one book each, so by code.
      languages: ['en', 'ur'],
      // Atomic Habits' three editions and the Urdu translation's one.
      editionCount: 4,
      series: [
        {
          slug: 'habits',
          name: 'Habits',
          works: [
            {
              position: 1,
              slug: 'atomic-habits',
              title: 'Atomic Habits',
              titleUr: null,
              // The edition a card shows (in stock, default), and every language the book's editions are in.
              languageCode: 'en',
              languages: ['en'],
              price: { pricePaisa: 109_500, wasPaisa: 146_000, percentOff: 25 },
              // That edition, for its cover beside the title and Buy the set.
              edition: {
                id: expect.any(String),
                format: 'PAPERBACK',
                coverPath: null,
                availability: { state: 'in_stock', canBuy: true },
              },
            },
          ],
        },
      ],
    });
  });

  it('returns 404 for unknown people and for people with no visible books', async () => {
    expect((await get('/api/v1/contributors/nobody')).status).toBe(404);
    // Credited only as an edition's translator, with no work of their own.
    expect((await get('/api/v1/contributors/translator-x')).status).toBe(404);
  });
});
