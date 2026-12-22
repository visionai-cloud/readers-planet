import { expect, test } from '@playwright/test';
import { sql } from './db';
import { watchForErrors } from './errors';

// Sample catalog: Atomic Habits has three editions (Rs 1,095 on sale from Rs 1,460; Rs 895; a hardcover on order)
// and an Urdu translation at Rs 850.

test('a book page shows price and stock on the first phone screen, without errors', async ({ page, isMobile }) => {
  const errors = watchForErrors(page);
  const res = await page.goto('/books/atomic-habits');
  expect(res?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Atomic Habits');
  await expect(page.getByRole('link', { name: 'James Clear' }).first()).toHaveAttribute('href', '/authors/james-clear');
  const price = page.getByText('Rs 1,095', { exact: true }).first();
  await expect(price).toBeVisible();
  // Phones say "Save 25%"; desktop "−25%, save Rs 365" (the design's two wordings).
  await expect(page.getByText(isMobile ? 'Save 25%' : '−25%, save Rs 365', { exact: true })).toBeVisible();
  // The book's own button: the cards on the shelves below are named after their books ("Add to cart: Deep Work").
  const addToCart = page.getByRole('button', { name: 'Add to cart', exact: true });
  await expect(addToCart).toBeVisible();
  if (isMobile) {
    // CLAUDE.md: price and Add to cart visible on the first mobile screen.
    for (const el of [price, addToCart]) {
      const box = await el.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    }
  }
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Self-help');
  expect(errors).toEqual([]);
});

test('choosing another edition shows its price, and stays the same page for search engines', async ({
  page,
  isMobile,
}) => {
  await page.goto('/books/atomic-habits');
  // Phones list every edition; desktop offers the publisher as a choice (design: m-product.html, Product.dc.html).
  const editions = isMobile
    ? page.getByRole('region', { name: /Other editions/ })
    : page.getByRole('navigation', { name: 'Publisher' });
  await editions.getByRole('link', { name: /Sample Publisher B/ }).click();

  await expect(page).toHaveURL(/\/books\/atomic-habits\?edition=/);
  await expect(editions.getByRole('link', { name: /Sample Publisher B/ })).toHaveAttribute('aria-current', 'true');
  await expect(page.getByText('Rs 895', { exact: true }).first()).toBeVisible();
  // Search engines read the HTML the server sends: one canonical link, to the book's own address.
  const html = await (await page.request.get(page.url())).text();
  expect(html.match(/<link rel="canonical"[^>]*>/g)).toEqual([
    '<link rel="canonical" href="http://localhost:3000/books/atomic-habits"/>',
  ]);
  // In the browser after choosing (Next may keep the previous page's identical tag a moment), every one agrees.
  for (const href of await page
    .locator('link[rel="canonical"]')
    .evaluateAll((ls) => ls.map((l) => l.getAttribute('href')))) {
    expect(href).toBe('http://localhost:3000/books/atomic-habits');
  }
});

test('the book page describes the book and its offer for search engines', async ({ page }) => {
  await page.goto('/books/atomic-habits');
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const book = blocks.map((b) => JSON.parse(b)).find((d) => Array.isArray(d['@type']) && d['@type'].includes('Book'));
  expect(book).toMatchObject({
    name: 'Atomic Habits',
    author: [{ name: 'James Clear' }],
    offers: { price: '1095', priceCurrency: 'PKR', availability: 'https://schema.org/InStock' },
  });
});

test('a translation links back to the original, and the original to it', async ({ page, isMobile }) => {
  await page.goto('/books/atomic-habits');
  // Phones list the translation with the editions; desktop offers its language.
  const translation = isMobile
    ? page.getByRole('region', { name: /Other editions/ }).getByRole('link', { name: /Urdu translation/ })
    : page.getByRole('navigation', { name: 'Language' }).getByRole('link', { name: /Urdu/ });
  await translation.click();
  await expect(page).toHaveURL('/books/atomic-habits-urdu');
  await expect(page.getByText('Translation of').getByRole('link', { name: 'Atomic Habits' })).toHaveAttribute(
    'href',
    '/books/atomic-habits',
  );
});

test('unknown and malformed book and author addresses are real 404s', async ({ page }) => {
  for (const path of ['/books/no-such-book', '/books/Not_A_Slug', '/authors/nobody-at-all']) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
  }
});

test('an author page lists their books', async ({ page }) => {
  const res = await page.goto('/authors/james-clear');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('James Clear');
  await expect(page.getByRole('region', { name: 'Books' }).getByRole('article')).toHaveCount(2);
  // Their own page has no Author filter: it would only list them.
  await expect(page.getByRole('group', { name: 'Author', includeHidden: true })).toHaveCount(0);
});

test("a book's old address, from before staff renamed it, redirects permanently to the new one", async ({ page }) => {
  sql(`INSERT INTO "WorkSlug" (slug, "workId") SELECT 'atomic-habits-e2e-old', id FROM "Work" WHERE slug = 'atomic-habits'
       ON CONFLICT (slug) DO NOTHING;`);
  const res = await page.request.get('/books/atomic-habits-e2e-old', { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers()['location']).toBe('/books/atomic-habits');
  await page.goto('/books/atomic-habits-e2e-old');
  await expect(page).toHaveURL('/books/atomic-habits');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Atomic Habits');
});
