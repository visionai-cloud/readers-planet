import { expect, test } from './fixtures';
import { sql } from './db';

// Readers also bought, Often bought together and Readers also like, end to end: two customers' confirmed orders pair
// two books (and their authors), and the book and author pages show the pairing. It runs after the store's other tests
// (playwright.config.ts), on books and authors of its own, and removes them. The books go on a seeded shelf no test
// counts: the API knows its categories for a minute, so a new one would hide them that long.

test.describe.configure({ mode: 'serial' });

const run = `${Date.now()}`;
const bookA = `E2E pair book A ${run}`;
const bookB = `E2E pair book B ${run}`;
const authorB = `E2E pair author B ${run}`;

const cleanUp = () =>
  sql(`DELETE FROM "Order" WHERE "customerName" = 'E2E pair reader';
       DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE title LIKE 'E2E pair book %');
       DELETE FROM "Work" WHERE title LIKE 'E2E pair book %';
       DELETE FROM "Contributor" WHERE name LIKE 'E2E pair author %';`);

test.beforeAll(() => {
  cleanUp();
  sql(`INSERT INTO "Contributor" (id, slug, name, "updatedAt") VALUES
         (gen_random_uuid(), 'e2e-pair-author-a-${run}', 'E2E pair author A ${run}', now()),
         (gen_random_uuid(), 'e2e-pair-author-b-${run}', '${authorB}', now());
       INSERT INTO "Work" (id, slug, title, "originalLanguage", "updatedAt") VALUES
         (gen_random_uuid(), 'e2e-pair-book-a-${run}', '${bookA}', 'en', now()),
         (gen_random_uuid(), 'e2e-pair-book-b-${run}', '${bookB}', 'en', now());
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary")
         SELECT w.id, c.id, true FROM "Work" w, "Category" c
         WHERE w.title IN ('${bookA}', '${bookB}') AND c.path = 'exam-and-academic/css-and-pms';
       INSERT INTO "WorkContributor" ("workId", "contributorId", role)
         SELECT w.id, c.id, 'AUTHOR' FROM "Work" w JOIN "Contributor" c
           ON c.slug = replace(w.slug, 'e2e-pair-book-', 'e2e-pair-author-')
         WHERE w.title IN ('${bookA}', '${bookB}');
       INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa", "stockQty", "isDefault", "updatedAt")
         SELECT gen_random_uuid(), w.id, w.title, 'en', 'PAPERBACK',
                CASE WHEN w.title = '${bookA}' THEN 100000 ELSE 72500 END, 5, true, now()
         FROM "Work" w WHERE w.title IN ('${bookA}', '${bookB}');
       -- Two customers, each with a confirmed order of both books.
       WITH o AS (
         INSERT INTO "Order" (id, "customerName", phone, "shipCity", "shipArea", "shipLine1", status, "paymentMethod",
                              "subtotalPaisa", "shippingPaisa", "totalPaisa", "updatedAt")
         VALUES (gen_random_uuid(), 'E2E pair reader', '+923451110001', 'Lahore', 'Gulberg III', 'House 12', 'CONFIRMED',
                 'COD', 172500, 0, 172500, now()),
                (gen_random_uuid(), 'E2E pair reader', '+923451110002', 'Karachi', 'Clifton', 'Flat 4', 'CONFIRMED',
                 'COD', 172500, 0, 172500, now())
         RETURNING id)
       INSERT INTO "OrderItem" (id, "orderId", "editionId", title, "formatLabel", "unitPricePaisa", quantity, "lineTotalPaisa")
         SELECT gen_random_uuid(), o.id, e.id, w.title, 'Paperback', e."pricePaisa", 1, e."pricePaisa"
         FROM o, "Edition" e JOIN "Work" w ON w.id = e."workId" WHERE w.title IN ('${bookA}', '${bookB}');`);
});
test.afterAll(cleanUp);

test('a book shows what its readers bought too, and offers it beside the cart once added', async ({ page }) => {
  await page.goto(`/books/e2e-pair-book-a-${run}`);
  const shelf = page.getByRole('region', { name: 'Readers also bought' });
  await expect(shelf.getByRole('link', { name: bookB })).toBeVisible();

  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Added to your cart' });
  await expect(sheet.getByRole('heading', { name: 'Often bought together' })).toBeVisible();
  await sheet.getByRole('button', { name: new RegExp(`^\\+ Rs 725\\s?: add ${bookB} to your cart$`) }).click();
  await expect(sheet.getByRole('button', { name: new RegExp(`^Added\\s?: ${bookB}$`) })).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'View cart (2)' })).toBeVisible();

  await sheet.getByRole('link', { name: 'View cart (2)' }).click();
  await expect(page.getByRole('link', { name: bookA }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: bookB }).first()).toBeVisible();
});

test('an author’s page shows the authors their readers bought too', async ({ page }) => {
  await page.goto(`/authors/e2e-pair-author-a-${run}`);
  await page.getByRole('region', { name: 'Readers also like' }).getByRole('link', { name: authorB }).click();
  await expect(page).toHaveURL(`/authors/e2e-pair-author-b-${run}`);
  await expect(page.getByRole('heading', { level: 1, name: authorB })).toBeVisible();
});
