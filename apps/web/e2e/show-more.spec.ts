import { sql } from './db';
import { expect, test } from './fixtures';

// Phones' Show more books, on a category with more books than five pages: 130 sample books by one sample author,
// added for the test and taken away after it. Runs with the tests that change the catalog.
//
// Their ids are the same every run (made from each book's number), not random, and valid UUIDs (version 4, as the API
// checks ids): ...8000-000000000001 for book 1, ...9000-... for its edition. Added at the same moment, they list in id
// order; with new ids each run, a listing the store still had cached from an earlier run (it serves a stale page once
// while it fetches a fresh one) put other books first, so Show more's fresh list moved the books on screen and the
// browser's scroll anchoring followed them, losing the shopper's place.

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const add = () =>
  sql(`WITH c AS (SELECT id FROM "Category" WHERE path = 'children/ages-0-3'),
            a AS (INSERT INTO "Contributor" (id, slug, name, tagline, bio, "updatedAt")
                  VALUES ('00000000-0000-4000-a000-000000000001'::uuid, 'e2e-more-author', 'E2E more author',
                          'Sample writer', repeat('Sample text about this writer. ', 30) || 'The very end.', now())
                  RETURNING id),
            w AS (INSERT INTO "Work" (id, slug, title, "originalLanguage", "updatedAt")
                  SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'e2e-more-' || n,
                         'E2E more book ' || n, 'en', now()
                  FROM generate_series(1, 130) n RETURNING id, slug),
            e AS (INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa",
                                         "stockQty", "isDefault", "updatedAt")
                  -- Every tenth in Urdu, every thirteenth out of stock: for the author's quick filters.
                  SELECT ('00000000-0000-4000-9000-' || lpad(split_part(w.slug, '-', 3), 12, '0'))::uuid, w.id,
                         'E2E more book',
                         CASE WHEN split_part(w.slug, '-', 3)::int % 10 = 0 THEN 'ur' ELSE 'en' END, 'PAPERBACK', 50000,
                         CASE WHEN split_part(w.slug, '-', 3)::int % 13 = 0 THEN 0 ELSE 5 END, true, now() FROM w),
            wc AS (INSERT INTO "WorkContributor" ("workId", "contributorId", role) SELECT w.id, a.id, 'AUTHOR' FROM w, a)
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary") SELECT w.id, c.id, true FROM w, c;`);
// Editions and links first: the database doesn't remove them with the book.
const remove = () =>
  sql(`DELETE FROM "WorkCategory" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug LIKE 'e2e-more-%');
       DELETE FROM "WorkContributor" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug LIKE 'e2e-more-%');
       DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug LIKE 'e2e-more-%');
       DELETE FROM "Work" WHERE slug LIKE 'e2e-more-%';
       DELETE FROM "Contributor" WHERE slug = 'e2e-more-author';`);
test.beforeAll(async () => {
  await remove();
  await add();
});
test.afterAll(remove);

test('phones show more books under the first page, keeping the place, and stay sorted', async ({ page }) => {
  // The store reads the catalog through a one-minute cache: wait for the new books.
  await expect(async () => {
    await page.goto('/categories/children');
    await expect(page.getByText('Showing 24 of 130')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });
  await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue('newest');
  await expect(page.getByRole('combobox', { name: 'Sort by' }).locator('option:checked')).toHaveText('Sort: Newest');
  await expect(page.getByRole('article')).toHaveCount(24);

  const more = page.getByRole('link', { name: 'Show more books' });
  await expect(more).toHaveAttribute('href', '/categories/children?upto=2#book-25');
  await more.scrollIntoViewIfNeeded();
  await more.click();
  await expect(page).toHaveURL('/categories/children?upto=2#book-25');
  await expect(page.getByText('Showing 48 of 130')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(48);
  await expect(page.getByRole('link', { name: 'Show more books' })).toHaveAttribute(
    'href',
    '/categories/children?upto=3#book-49',
  );
  // The shopper's place is kept: the first new book is on screen, not the top of the list.
  await expect(page.locator('#book-25')).toBeInViewport();
  // Not a page of its own for search engines.
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/categories\/children$/);

  // The Filter and Sort bar stays right under the header while the list scrolls.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
  const header = (await page.locator('header').first().boundingBox())!;
  const bar = (await page
    .getByRole('button', { name: /^Filter/ })
    .locator('xpath=..')
    .boundingBox())!;
  expect(Math.round(bar.y)).toBe(Math.round(header.y + header.height));
});

test('without JavaScript, Show more books is a plain link that lands on the first new book', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('/categories/children');
  await page.getByRole('link', { name: 'Show more books' }).click();
  await expect(page).toHaveURL('/categories/children?upto=2#book-25');
  await expect(page.locator('#book-25')).toBeInViewport();
  await context.close();
});

test('after five pages of Show more, numbered pages go on from page 6', async ({ page }) => {
  await page.goto('/categories/children?upto=5');
  await expect(page.getByText('Showing 120 of 130')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Show more books' })).toHaveCount(0);
  const pages = page.getByRole('navigation', { name: 'Pages' }).filter({ visible: true });
  await expect(pages.getByRole('link', { name: 'Page 5' })).toHaveAttribute('aria-current', 'page');
  await expect(pages.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/categories/children?page=6');
});

test('on a wide screen, page links after Show more books go to one page each', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('/categories/children?upto=2');
  const pages = page.getByRole('navigation', { name: 'Pages' }).filter({ visible: true });
  await expect(pages.getByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
  await expect(pages.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/categories/children?page=3');
  await pages.getByRole('link', { name: 'Previous' }).click();
  await expect(page).toHaveURL('/categories/children');
  await expect(page.getByRole('article')).toHaveCount(24);
  await context.close();
});

test('an author’s page lists their books under All books, with Sort and no filter column (design)', async ({
  page,
}) => {
  await page.goto('/authors/e2e-more-author');
  await expect(page.getByText('Showing 24 of 130')).toBeVisible();
  await expect(page.getByText('130 books · in English and Urdu')).toBeVisible();
  await expect(page.getByRole('heading', { name: /^All books/ })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Sort by' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Filter/ })).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Filters' })).toHaveCount(0);
});

test('an author’s page tells about them, cut short on phones until Read more', async ({ page }) => {
  await page.goto('/authors/e2e-more-author');
  await expect(page.getByText('Sample writer · 130 books')).toBeVisible();
  const about = page.getByRole('region', { name: 'About the author' });
  const text = about.getByText(/^Sample text about this writer/);
  const short = (await text.locator('xpath=..').boundingBox())!.height;
  expect(short).toBeLessThan(150);
  await about.getByRole('button', { name: 'Read more' }).click();
  await expect(about.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
  expect((await text.locator('xpath=..').boundingBox())!.height).toBeGreaterThan(short * 2);
});

test('an author’s All books chips narrow the list in one tap, counting all their books', async ({ page }) => {
  await page.goto('/authors/e2e-more-author');
  const chips = page.getByRole('navigation', { name: 'Quick filters' });
  await expect(chips.getByRole('link')).toHaveText(['All 130', 'English 117', 'Urdu 13', 'In stock 120']);
  await expect(chips.getByRole('link', { name: 'All 130' })).toHaveAttribute('aria-current', 'page');
  await chips.getByRole('link', { name: 'Urdu 13' }).click();
  await expect(page).toHaveURL('/authors/e2e-more-author?language=ur');
  await expect(page.getByRole('article')).toHaveCount(13);
  // The header keeps the author's totals; the count shown is still announced to screen readers.
  await expect(page.getByText('130 books · in English and Urdu')).toBeVisible();
  await expect(page.getByText('13 books shown')).toBeAttached();
  // Still counted from all their books, the current chip marked.
  await expect(chips.getByRole('link', { name: 'Urdu 13' })).toHaveAttribute('aria-current', 'page');
  await expect(chips.getByRole('link', { name: 'In stock 120' })).toHaveAttribute(
    'href',
    '/authors/e2e-more-author?availability=in_stock',
  );
});

test('the sample books have ids the API takes: one is priced for a cart', async ({ page }) => {
  const res = await page.request.post('/api/v1/checkout/quote', {
    data: { items: [{ editionId: '00000000-0000-4000-9000-000000000025', quantity: 1 }] },
  });
  expect(res.status()).toBe(200);
  expect((await res.json()).lines).toEqual([
    expect.objectContaining({ slug: 'e2e-more-25', unitPricePaisa: 50_000, problem: null }),
  ]);
});
