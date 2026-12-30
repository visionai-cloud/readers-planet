import { expect, test } from './fixtures';
import { sql } from './db';

// The Goodreads rating filter, end to end: three books of its own (rated 4.40, 3.60, and not at all) on a seeded shelf
// no other test counts, so the API's one-minute category cache already knows the shelf. Removed after.
//
// Their slugs and titles are the same every run, not timestamped: the store keeps a page for a minute (and serves a
// stale copy once while it fetches a fresh one), so a second run or a retry may see the last run's shelf first; with
// the same books, that page still matches.

test.describe.configure({ mode: 'serial' });

const SHELF = '/categories/exam-and-academic/mdcat-and-ecat';
const HIGH = 'E2E rated high';
const MID = 'E2E rated mid';
const UNRATED = 'E2E unrated';
const SLUGS = "'e2e-rated-high', 'e2e-rated-mid', 'e2e-unrated'";

const cleanUp = () =>
  sql(`DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug IN (${SLUGS}));
       DELETE FROM "Work" WHERE slug IN (${SLUGS});`);

test.beforeAll(() => {
  cleanUp();
  sql(`INSERT INTO "Work" (id, slug, title, "originalLanguage", "goodreadsRating", "goodreadsCount", "updatedAt") VALUES
         (gen_random_uuid(), 'e2e-rated-high', '${HIGH}', 'en', 440, 900, now()),
         (gen_random_uuid(), 'e2e-rated-mid', '${MID}', 'en', 360, 120, now()),
         (gen_random_uuid(), 'e2e-unrated', '${UNRATED}', 'en', NULL, NULL, now());
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary")
         SELECT w.id, c.id, true FROM "Work" w, "Category" c
         WHERE w.slug IN (${SLUGS}) AND c.path = 'exam-and-academic/mdcat-and-ecat';
       INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa", "stockQty", "isDefault", "updatedAt")
         SELECT gen_random_uuid(), w.id, w.title, 'en', 'PAPERBACK', 100000, 5, true, now()
         FROM "Work" w WHERE w.slug IN (${SLUGS});`);
});
test.afterAll(cleanUp);

test('shoppers pick books rated 3 or 4 stars and up on Goodreads, one step at a time, and take it off', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  const rating = sidebar.getByRole('group', { name: 'Goodreads rating' });
  // The store keeps a page's books for a minute: another page may have loaded this shelf before the books came.
  await expect(async () => {
    await page.goto(SHELF);
    // Starts folded, as the long filters do.
    await sidebar.locator('summary').filter({ hasText: 'Goodreads rating' }).click({ timeout: 2_000 });
    await expect(rating.getByRole('radio', { name: /^4 stars and up 1$/ })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });
  await expect(rating.getByRole('radio', { name: /^3 stars and up 2$/ })).toBeVisible();
  await expect(rating.getByRole('radio', { name: 'Any rating' })).toBeChecked();
  const books = page.getByRole('article');

  await rating.getByRole('radio', { name: /^3 stars and up/ }).check();
  await expect(page).toHaveURL(`${SHELF}?rating=3`);
  await expect(books).toHaveCount(2);
  await expect(books.filter({ hasText: UNRATED })).toHaveCount(0);

  // Narrowed to 4 stars and up: it replaces 3 and up.
  await rating.getByRole('radio', { name: /^4 stars and up/ }).check();
  await expect(page).toHaveURL(`${SHELF}?rating=4`);
  await expect(books).toHaveCount(1);
  await expect(books.first()).toContainText(HIGH);
  // The card shows the rating that let it in, and says whose it is.
  await expect(books.first()).toContainText('4.40 on Goodreads');
  await expect(rating.getByRole('radio', { name: /^3 stars and up/ })).not.toBeChecked();

  const chip = page
    .getByRole('list', { name: 'Filters applied' })
    .getByRole('link', { name: /^Goodreads 4 stars and up/ })
    .last();
  await chip.click();
  await expect(page).toHaveURL(SHELF);
  await expect(books).toHaveCount(3);

  // Any rating takes it off too.
  await rating.getByRole('radio', { name: /^4 stars and up/ }).check();
  await expect(page).toHaveURL(`${SHELF}?rating=4`);
  await rating.getByRole('radio', { name: 'Any rating' }).check();
  await expect(page).toHaveURL(SHELF);
  await expect(books).toHaveCount(3);
});

test('the book page heads its rating "Goodreads ratings", so shoppers don’t take it for the shop’s own', async ({
  page,
}) => {
  await page.goto('/books/e2e-rated-high');
  const ratings = page.getByRole('region', { name: 'Goodreads ratings' });
  await expect(ratings).toContainText('4.40');
  // The whole line: it once said "on Goodreads on Goodreads".
  await expect(ratings.getByText('900 ratings on Goodreads', { exact: true })).toBeVisible();
  await expect(ratings.getByRole('link', { name: /Read reviews on Goodreads/ })).toBeVisible();
});
