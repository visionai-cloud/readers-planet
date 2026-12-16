import { expect, test } from '@playwright/test';

// Requests only: one viewport is enough.
test.skip(({ isMobile }) => isMobile, 'Desktop only (no page rendering)');

test('robots.txt lets crawlers read the store (so they see noindex before launch) but not the admin', async ({
  request,
}) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toContain('Allow: /');
  expect(text).toContain('Disallow: /admin');
  expect(text).toContain('Disallow: /api/');
  // The e2e store doesn't allow indexing, so no sitemap is announced.
  expect(text).not.toContain('Sitemap:');
});

test('the sitemap index lists the pages file and the books files, which list the sample catalog', async ({
  request,
}) => {
  const index = await request.get('/sitemap.xml');
  expect(index.status()).toBe(200);
  expect(index.headers()['content-type']).toContain('application/xml');
  const xml = await index.text();
  expect(xml).toContain('<loc>http://localhost:3000/sitemaps/pages.xml</loc>');
  expect(xml).toContain('<loc>http://localhost:3000/sitemaps/books-1.xml</loc>');

  const pages = await (await request.get('/sitemaps/pages.xml')).text();
  expect(pages).toContain('<loc>http://localhost:3000/categories/non-fiction/self-help</loc>');
  expect(pages).toContain('<loc>http://localhost:3000/authors/james-clear</loc>');
  const books = await (await request.get('/sitemaps/books-1.xml')).text();
  expect(books).toMatch(
    /<url><loc>http:\/\/localhost:3000\/books\/atomic-habits<\/loc><lastmod>[^<]+<\/lastmod><\/url>/,
  );

  expect((await request.get('/sitemaps/books-99.xml')).status()).toBe(404);
  expect((await request.get('/sitemaps/other.xml')).status()).toBe(404);
});
