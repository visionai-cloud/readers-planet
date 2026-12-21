import { sql } from './db';
import { expect, test } from './fixtures';

// Phones' Show more books, on a category with more books than a page: 30 sample books added for the test and taken
// away after it. Runs with the tests that change the catalog.

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const add = () =>
  sql(`WITH c AS (SELECT id FROM "Category" WHERE path = 'children/ages-0-3'),
            w AS (INSERT INTO "Work" (id, slug, title, "originalLanguage", "updatedAt")
                  SELECT gen_random_uuid(), 'e2e-more-' || n, 'E2E more book ' || n, 'en', now()
                  FROM generate_series(1, 30) n RETURNING id, slug),
            e AS (INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa",
                                         "stockQty", "isDefault", "updatedAt")
                  SELECT gen_random_uuid(), w.id, 'E2E more book', 'en', 'PAPERBACK', 50000, 5, true, now() FROM w)
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary") SELECT w.id, c.id, true FROM w, c;`);
// Editions and category links first: the database doesn't remove them with the book.
const remove = () =>
  sql(`DELETE FROM "WorkCategory" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug LIKE 'e2e-more-%');
       DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug LIKE 'e2e-more-%');
       DELETE FROM "Work" WHERE slug LIKE 'e2e-more-%';`);
test.beforeAll(async () => {
  await remove();
  await add();
});
test.afterAll(remove);

test('phones show more books under the first page, keeping the place, and stay sorted', async ({ page }) => {
  // The store reads the catalog through a one-minute cache: wait for the new books.
  await expect(async () => {
    await page.goto('/categories/children');
    await expect(page.getByText('Showing 24 of 30')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });
  await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue('newest');
  await expect(page.getByRole('combobox', { name: 'Sort by' }).locator('option:checked')).toHaveText('Sort: Newest');
  await expect(page.getByRole('article')).toHaveCount(24);

  const more = page.getByRole('link', { name: 'Show more books' });
  await expect(more).toHaveAttribute('href', '/categories/children?upto=2#book-25');
  await more.scrollIntoViewIfNeeded();
  await more.click();
  await expect(page).toHaveURL('/categories/children?upto=2#book-25');
  await expect(page.getByText('Showing 30 of 30')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(30);
  await expect(page.getByRole('link', { name: 'Show more books' })).toHaveCount(0);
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
