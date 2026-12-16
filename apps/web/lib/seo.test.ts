import { describe, expect, it } from 'vitest';
import { robotsFor, sitemapFor } from './seo';

const ORIGIN = 'https://shop.example';

describe('robotsFor', () => {
  it('keeps every crawler out until indexing is switched on (staging, local builds)', () => {
    expect(robotsFor(false, ORIGIN)).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('then opens the store, keeps the admin and the API out, and points to the sitemap', () => {
    expect(robotsFor(true, ORIGIN)).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] },
      sitemap: 'https://shop.example/sitemap.xml',
    });
  });
});

describe('sitemapFor', () => {
  it('lists the home page, all books, and every book, category and author page as absolute URLs', () => {
    const entries = sitemapFor(
      {
        works: [{ slug: 'home-fire', updatedAt: '2026-12-01T10:00:00.000Z' }],
        categories: [{ path: 'fiction/classics' }],
        authors: [{ slug: 'kamila-shamsie' }],
      },
      ORIGIN,
    );
    expect(entries).toEqual([
      { url: 'https://shop.example/', changeFrequency: 'daily', priority: 1 },
      { url: 'https://shop.example/books', changeFrequency: 'daily', priority: 0.8 },
      { url: 'https://shop.example/categories/fiction/classics', changeFrequency: 'daily', priority: 0.7 },
      { url: 'https://shop.example/books/home-fire', lastModified: '2026-12-01T10:00:00.000Z', priority: 0.6 },
      { url: 'https://shop.example/authors/kamila-shamsie', priority: 0.5 },
    ]);
  });
});
