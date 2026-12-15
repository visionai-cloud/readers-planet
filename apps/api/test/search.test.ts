import { createPrismaClient } from '@rp/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { buildApp } from '../src/app';
import { loadCatalogFixtures } from './catalog-fixtures';

// Public routes; sign-in arrives in Phase 3, so only the no-login case runs (see catalog.test.ts).
const db = createPrismaClient(inject('databaseUrl'));
const app = buildApp({ db, logLevel: 'silent', version: 'test' });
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

describe('GET /api/v1/works?q= (search)', () => {
  it('finds books by title, best match first', async () => {
    const { status, body } = await get('/api/v1/works?q=atomic%20habits');
    expect(status).toBe(200);
    expect(slugs(body)[0]).toBe('atomic-habits');
    expect(slugs(body)).toContain('atomic-habits-urdu');
  });

  it('tolerates typos', async () => {
    expect(slugs((await get('/api/v1/works?q=atomc%20habbits')).body)).toContain('atomic-habits');
  });

  it('finds books by author name, Urdu name or another spelling of it', async () => {
    expect(slugs((await get('/api/v1/works?q=james%20clear')).body).sort()).toEqual([
      'atomic-habits',
      'atomic-habits-urdu',
    ]);
    expect(slugs((await get(`/api/v1/works?q=${encodeURIComponent('Umaira Ahmad')}`)).body)).toEqual(['peer-e-kamil']);
    expect(slugs((await get(`/api/v1/works?q=${encodeURIComponent('عمیرہ')}`)).body)).toEqual(['peer-e-kamil']);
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

describe('GET /api/v1/contributors/:slug', () => {
  it("returns the author's profile, number of visible books and series in reading order", async () => {
    const { status, body, headers } = await get('/api/v1/contributors/james-clear');
    expect(status).toBe(200);
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(body).toEqual({
      slug: 'james-clear',
      name: 'James Clear',
      nameUr: null,
      bio: null,
      photoPath: null,
      workCount: 2,
      series: [
        {
          slug: 'habits',
          name: 'Habits',
          works: [{ position: 1, slug: 'atomic-habits', title: 'Atomic Habits', titleUr: null }],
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
