import { expect, test } from './fixtures';
import { sql } from './db';
import { watchForErrors } from './errors';
import { enrolledStaff } from './staff';

// Categories and people in the admin, end to end: staff give a category and an author new addresses, and the store's
// old addresses redirect to the new ones. A category with a book can't be deleted. It runs after the store's other
// tests (playwright.config.ts) on a shelf, a writer and a book of its own, and removes them.

test.describe.configure({ mode: 'serial' });

const run = `${Date.now()}`;
const shelf = `e2e-shelf-${run}`;
const writer = `e2e-writer-${run}`;

const cleanUp = () =>
  sql(`DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE title LIKE 'E2E shelf book %');
       DELETE FROM "Work" WHERE title LIKE 'E2E shelf book %';
       DELETE FROM "Contributor" WHERE name LIKE 'E2E writer %' OR name LIKE 'E2E twin %' OR name LIKE 'E2E pair %';
       DELETE FROM "Supplier" WHERE name LIKE 'E2E vendor %';
       DELETE FROM "Category" WHERE name LIKE 'E2E shelf %';`);

test.beforeAll(() => {
  cleanUp();
  sql(`INSERT INTO "Category" (id, slug, path, depth, name, "updatedAt")
         VALUES (gen_random_uuid(), '${shelf}', '${shelf}', 0, 'E2E shelf ${run}', now());
       INSERT INTO "Contributor" (id, slug, name, "updatedAt")
         VALUES (gen_random_uuid(), '${writer}', 'E2E writer ${run}', now());
       INSERT INTO "Work" (id, slug, title, "originalLanguage", "updatedAt")
         VALUES (gen_random_uuid(), 'e2e-shelf-book-${run}', 'E2E shelf book ${run}', 'en', now());
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary")
         SELECT w.id, c.id, true FROM "Work" w, "Category" c WHERE w.slug = 'e2e-shelf-book-${run}' AND c.path = '${shelf}';
       INSERT INTO "WorkContributor" ("workId", "contributorId", role)
         SELECT w.id, c.id, 'AUTHOR' FROM "Work" w, "Contributor" c WHERE w.slug = 'e2e-shelf-book-${run}' AND c.slug = '${writer}';
       INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa", "stockQty", "isDefault", "updatedAt")
         SELECT gen_random_uuid(), w.id, w.title, 'en', 'PAPERBACK', 100000, 5, true, now() FROM "Work" w
         WHERE w.slug = 'e2e-shelf-book-${run}';`);
});
test.afterAll(cleanUp);

// The author's test goes first: the category page lists the book, and the store would prefetch its author link,
// caching the author's page at the old address for the store's minute (the redirect follows after that).
test('an author given a new page address keeps the old one working', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto('/admin/authors');
  await page.getByRole('search').getByLabel('Search', { exact: true }).fill(`E2E writer ${run}`);
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: `E2E writer ${run}` }).click();
  await expect(page.getByText('Credited on 1 book')).toBeVisible();

  await page.getByLabel('Other spellings (optional)').fill('E. Writer');
  await page.getByLabel('Page address').fill(`${writer}-new`);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toHaveText(
    'Saved. Their old address now leads here.',
  );

  await page.goto(`/authors/${writer}`);
  await expect(page).toHaveURL(`/authors/${writer}-new`);
  await expect(page.getByRole('heading', { level: 1, name: `E2E writer ${run}` })).toBeVisible();
});

test('an author gets a photo and a line under their name, from the list of people missing one', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto('/admin/authors');
  await page.getByRole('navigation', { name: 'Show' }).getByRole('link', { name: 'No photo yet' }).click();
  // There first: a search sent sooner would be the whole list's.
  await expect(page).toHaveURL(/[?&]missing=photo/);
  await page.getByRole('search').getByLabel('Search', { exact: true }).fill(`E2E writer ${run}`);
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  // The search keeps the list to people without a photo.
  await expect(page).toHaveURL(/[?&]missing=photo/);
  await expect(page.getByRole('row', { name: new RegExp(`E2E writer ${run}`) })).toContainText('Missing');
  await page.getByRole('link', { name: `E2E writer ${run}` }).click();

  const photo = page.getByRole('region', { name: 'Photo' });
  await photo.getByLabel('Upload a photo').setInputFiles({
    name: 'writer.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2_000, 5)]),
  });
  await expect(photo.getByRole('status')).toHaveText('Photo saved.');
  await expect(photo.getByText('Shown on their page.')).toBeVisible();
  const stored = (await (await page.request.get('http://localhost:54999/stored')).json()) as string[];
  expect(stored.some((path) => /^covers\/authors\/[0-9a-f-]{36}\/[0-9a-f]{16}\.jpg$/.test(path))).toBe(true);

  await page.getByLabel('Under their name (optional)').fill('Novelist');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // The details' own message ("Photo saved." is the photo's, above).
  await expect(page.getByRole('status').filter({ hasText: /^Saved\.$/ })).toBeVisible();
  // Their page has both (the page itself is cached for a minute after the test above opened it).
  const profile = await (await page.request.get(`/api/v1/contributors/${writer}-new`)).json();
  expect(profile).toMatchObject({ tagline: 'Novelist', photoPath: expect.stringMatching(/^authors\//) });
});

test('staff keep suppliers, which only they see: added with their details and found again', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto('/admin/suppliers');
  await page.getByRole('link', { name: 'Add a supplier' }).click();
  await page.getByLabel('Name', { exact: true }).fill(`E2E vendor ${run}`);
  await page.getByLabel('Phone (optional)').fill('ring them');
  await page.getByRole('button', { name: 'Add supplier' }).click();
  await expect(page.getByText('Enter a phone number, like 0300 1234567')).toBeVisible();
  await expect(page.getByLabel('Phone (optional)')).toBeFocused();
  await page.getByLabel('Phone (optional)').fill('042 3576 1234');
  await page.getByLabel('City (optional)').fill('Lahore');
  await page.getByRole('button', { name: 'Add supplier' }).click();
  await expect(page.getByRole('heading', { level: 1, name: `E2E vendor ${run}` })).toBeVisible();
  await expect(page.getByText('Supplies 0 editions')).toBeVisible();

  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Suppliers' }).click();
  await page.getByRole('search').getByLabel('Search', { exact: true }).fill('lahore');
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('row', { name: new RegExp(`E2E vendor ${run}`) })).toContainText('042 3576 1234');
});

test('the categories fold open by department, and Find a category goes to one’s editor', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto('/admin/categories');
  const under = page.getByRole('list', { name: 'Under Fiction' });
  await expect(under).toBeHidden();
  // The department's row folds open (its name, not the Edit link beside it).
  await page
    .getByRole('list', { name: 'Categories' })
    .locator('summary')
    .filter({ hasText: /^Fiction\/categories\/fiction/ })
    .click();
  await expect(under).toBeVisible();
  await expect(under.getByText('/categories/fiction/classics', { exact: true })).toBeVisible();

  await page.getByLabel('Find a category').fill('class');
  await page
    .getByRole('list', { name: 'Categories found' })
    .getByRole('link', { name: /^Classics/ })
    .click();
  await expect(page).toHaveURL(/\/admin\/categories\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Classics');
});

test('a category given a new address keeps its old one working, and can’t be deleted while it has books', async ({
  page,
}) => {
  const errors = watchForErrors(page);
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Categories' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Categories');
  await page
    .getByRole('list', { name: 'Categories' })
    .getByRole('link', { name: `E2E shelf ${run}` })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`E2E shelf ${run}`);

  await page.getByLabel('Address', { exact: true }).fill(`${shelf}-moved`);
  await expect(page.getByText(`/categories/${shelf}-moved. Changing it moves the category`)).toBeVisible();
  await page.getByRole('button', { name: 'Save category' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toHaveText(
    'Saved. Its old address now leads here.',
  );

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Delete category' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'book' })).toHaveText(
    `E2E shelf ${run} has 1 book in it. Move it to another category first.`,
  );
  expect(errors.filter((e) => !e.startsWith('409 '))).toEqual([]);

  // The store: the old address goes to the new one.
  await page.goto(`/categories/${shelf}?sort=title`);
  await expect(page).toHaveURL(`/categories/${shelf}-moved?sort=title`);
  await expect(page.getByRole('heading', { level: 1, name: `E2E shelf ${run}` })).toBeVisible();
});

test('staff merge a person typed two ways, and keep two different people apart', async ({ page }) => {
  sql(`INSERT INTO "Contributor" (id, slug, name, "updatedAt") VALUES
         (gen_random_uuid(), 'e2e-twin-ahmed-${run}', 'E2E twin Ahmed ${run}', now()),
         (gen_random_uuid(), 'e2e-twin-ahmad-${run}', 'E2E twin Ahmad ${run}', now()),
         (gen_random_uuid(), 'e2e-pair-hamid-${run}', 'E2E pair Hamid ${run}', now()),
         (gen_random_uuid(), 'e2e-pair-hameed-${run}', 'E2E pair Hameed ${run}', now());`);
  await enrolledStaff(page);
  await page.goto('/admin/authors');
  const dupes = page.getByRole('region', { name: 'Possible duplicates' });
  const both = (a: string, b: string) =>
    dupes
      .getByRole('row')
      .filter({ hasText: `${a} ${run}` })
      .filter({ hasText: `${b} ${run}` });
  const twins = both('E2E twin Ahmed', 'E2E twin Ahmad');
  await expect(twins).toContainText('Sounds alike');

  // Merging asks first: it can't be undone.
  page.once('dialog', (d) => void d.accept());
  await twins.getByRole('button', { name: /^Merge/ }).click();
  await expect(dupes.getByRole('status')).toHaveText(/^E2E twin Ahma?e?d \d+ merged into E2E twin Ahma?e?d \d+\.$/);
  await expect(twins).toHaveCount(0);
  // One of them is left, with the other's name as another spelling.
  await page.getByRole('search').getByLabel('Search', { exact: true }).fill(`E2E twin`);
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('link', { name: new RegExp(`^E2E twin Ahma?e?d ${run}$`) })).toHaveCount(1);

  const pair = both('E2E pair Hamid', 'E2E pair Hameed');
  await pair.getByRole('button', { name: /^Not the same/ }).click();
  await expect(dupes.getByRole('status')).toHaveText(/are kept apart\.$/);
  await page.reload();
  await expect(pair).toHaveCount(0);
});
