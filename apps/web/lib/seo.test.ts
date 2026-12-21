import { describe, expect, it } from 'vitest';
import { booksSitemap, pagesSitemap, parseSitemapFile, robotsFor, sitemapIndexXml } from './seo';

const ORIGIN = 'https://shop.example';

describe('robotsFor', () => {
  it('lets crawlers read pages before launch, so they see each page’s noindex (blocking them would hide it)', () => {
    expect(robotsFor(false, ORIGIN)).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/account'] },
    });
  });

  it('then points to the sitemap', () => {
    expect(robotsFor(true, ORIGIN)).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/account'] },
      sitemap: 'https://shop.example/sitemap.xml',
    });
  });
});

describe('the sitemap files', () => {
  it('index the pages file and one file per page of books', () => {
    expect(sitemapIndexXml(ORIGIN, 2)).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        '<sitemap><loc>https://shop.example/sitemaps/pages.xml</loc></sitemap>' +
        '<sitemap><loc>https://shop.example/sitemaps/books-1.xml</loc></sitemap>' +
        '<sitemap><loc>https://shop.example/sitemaps/books-2.xml</loc></sitemap>' +
        '</sitemapindex>',
    );
  });

  it('list the home page, all books, categories and authors, escaped', () => {
    const xml = pagesSitemap(
      { categories: [{ path: 'fiction/classics' }], authors: [{ slug: 'a&b' }], workPages: 1 },
      ORIGIN,
    );
    expect(xml).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        '<url><loc>https://shop.example/</loc></url>' +
        '<url><loc>https://shop.example/books</loc></url>' +
        '<url><loc>https://shop.example/delivery</loc></url>' +
        '<url><loc>https://shop.example/categories/fiction/classics</loc></url>' +
        '<url><loc>https://shop.example/authors/a%26b</loc></url>' +
        '</urlset>',
    );
  });

  it('list books with the day they last changed', () => {
    expect(booksSitemap([{ slug: 'home-fire', updatedAt: '2026-12-01T10:00:00.000Z' }], ORIGIN)).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        '<url><loc>https://shop.example/books/home-fire</loc><lastmod>2026-12-01T10:00:00.000Z</lastmod></url>' +
        '</urlset>',
    );
  });

  it('read a file name, and refuse anything else', () => {
    expect(parseSitemapFile('pages.xml')).toEqual({ kind: 'pages' });
    expect(parseSitemapFile('books-3.xml')).toEqual({ kind: 'books', page: 3 });
    for (const bad of ['books-0.xml', 'books-01.xml', 'books-x.xml', 'pages', 'other.xml', 'books-99999.xml']) {
      expect(parseSitemapFile(bad)).toBeNull();
    }
  });
});
