import { expect, test } from './fixtures';
import { sql } from './db';

// The Goodreads rating filter, end to end: three books of its own (rated 4.40, 3.60, and not at all) on a seeded shelf
// no other test counts, so the API's one-minute category cache already knows the shelf. Removed after.

test.describe.configure({ mode: 'serial' });

const run = `${Date.now()}`;
const SHELF = '/categories/exam-and-academic/mdcat-and-ecat';
const high = `E2E rated high ${run}`;
const mid = `E2E rated mid ${run}`;
const unrated = `E2E unrated ${run}`;

const cleanUp = () =>
  sql(`DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE title LIKE 'E2E rated %' OR title LIKE 'E2E unrated %');
       DELETE FROM "Work" WHERE title LIKE 'E2E rated %' OR title LIKE 'E2E unrated %';`);

test.beforeAll(() => {
  cleanUp();
  sql(`INSERT INTO "Work" (id, slug, title, "originalLanguage", "goodreadsRating", "goodreadsCount", "updatedAt") VALUES
         (gen_random_uuid(), 'e2e-rated-high-${run}', '${high}', 'en', 440, 900, now()),
         (gen_random_uuid(), 'e2e-rated-mid-${run}', '${mid}', 'en', 360, 120, now()),
         (gen_random_uuid(), 'e2e-unrated-${run}', '${unrated}', 'en', NULL, NULL, now());
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary")
         SELECT w.id, c.id, true FROM "Work" w, "Category" c
         WHERE w.title IN ('${high}', '${mid}', '${unrated}') AND c.path = 'exam-and-academic/mdcat-and-ecat';
       INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa", "stockQty", "isDefault", "updatedAt")
         SELECT gen_random_uuid(), w.id, w.title, 'en', 'PAPERBACK', 100000, 5, true, now()
         FROM "Work" w WHERE w.title IN ('${high}', '${mid}', '${unrated}');`);
});
test.afterAll(cleanUp);

test('shoppers narrow a shelf to books rated 4 or 3 stars and up on Goodreads, and the chip takes it off', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  const rating = sidebar.getByRole('group', { name: 'Goodreads rating' });
  // The store keeps a page's books for a minute: another page may have loaded this shelf before the books came.
  await expect(async () => {
    await page.goto(SHELF);
    await expect(rating.getByRole('checkbox', { name: /^4 stars and up 1$/ })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });
  await expect(rating.getByRole('checkbox', { name: /^3 stars and up 2$/ })).toBeVisible();

  await rating.getByRole('checkbox', { name: /^4 stars and up/ }).check();
  await expect(page).toHaveURL(`${SHELF}?rating=4`);
  const books = page.getByRole('article');
  await expect(books).toHaveCount(1);
  await expect(books.first()).toContainText(high);
  // The card shows the rating that let it in.
  await expect(books.first()).toContainText('4.40');

  const chip = page
    .getByRole('list', { name: 'Filters applied' })
    .getByRole('link', { name: /^Goodreads 4 stars and up/ })
    .last();
  await chip.click();
  await expect(page).toHaveURL(SHELF);
  await expect(page.getByRole('article')).toHaveCount(3);

  await page.goto(`${SHELF}?rating=3`);
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('article').filter({ hasText: unrated })).toHaveCount(0);
});
