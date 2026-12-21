import { expect, test } from './fixtures';
import { sql } from './db';
import { enrolledStaff } from './staff';

// Store content, end to end: staff set the store's details and publish a help page, which then shows in the store
// and its footer; a shopper asks for a book they can't find, and staff mark it found. It changes the footer, so it
// runs with the other tests that change the store, and removes what it added.

test.describe.configure({ mode: 'serial' });
const run = Date.now();
const TITLE = `E2E requested book ${run}`;
// A fresh number each run: the shop takes only a few requests an hour from one number.
const PHONE = `03${String(run).slice(-9)}`;

const cleanUp = () =>
  sql(`DELETE FROM "HelpPage"; DELETE FROM "StoreSettings";
       DELETE FROM "BookRequest" WHERE title LIKE 'E2E requested book%';`);
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

test('staff set the store’s hours and publish the returns page', async ({ page }) => {
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Store details' }).click();
  await page.getByLabel('Hours you answer').fill('Mon–Sat, 10 am – 7 pm');
  await page.getByLabel('Days to return a book').fill('7');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved. The store shows these within a minute.');

  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Help pages' }).click();
  await page.getByRole('link', { name: /Returns and refunds/ }).click();
  await page.getByLabel('Text').fill('## Wrong or damaged books\n\nMessage us within **7 days** of delivery.');
  // The preview shows it as the store will.
  await expect(page.getByRole('heading', { name: 'Wrong or damaged books' })).toBeVisible();
  await page.getByLabel('Published').check();
  await page.getByRole('button', { name: 'Save page' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved. Shoppers see this within a minute.');
});

test('the published page shows in the store and its footer', async ({ page }) => {
  // Store pages follow staff changes within a minute, their cache (docs/API.md).
  test.setTimeout(150_000);
  await expect
    .poll(async () => (await page.request.get('/help/returns')).status(), { timeout: 90_000, intervals: [5_000] })
    .toBe(200);
  const footerLink = page.getByRole('contentinfo').getByRole('link', { name: 'Returns and refunds' }).first();
  await expect(async () => {
    await page.goto('/');
    await expect(footerLink).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 90_000, intervals: [5_000] });
  await footerLink.click();
  await expect(page).toHaveURL('/help/returns');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Returns and refunds');
  await expect(page.getByRole('heading', { level: 2, name: 'Wrong or damaged books' })).toBeVisible();
  await expect(page.getByText('Mon–Sat, 10 am – 7 pm').first()).toBeVisible();
  // Pages the store has no place for are not found.
  expect((await page.goto('/help/no-such-page'))?.status()).toBe(404);
});

test('a shopper asks for a book, and staff mark it found', async ({ page }) => {
  await page.goto('/request-a-book');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Enter the title')).toBeVisible();
  await expect(page.getByLabel(/Book title/)).toBeFocused();

  await page.getByLabel(/Book title/).fill(TITLE);
  await page.getByLabel(/Author/).fill('Nimra Ahmed');
  await page.getByLabel('How many copies?').fill('2');
  await page.getByLabel(/Mobile number/).fill(PHONE);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeFocused();
  await expect(page.getByText(`We’ll look for ${TITLE} and reply by WhatsApp`)).toBeVisible();

  await enrolledStaff(page);
  await page
    .getByRole('navigation', { name: 'Admin' })
    .getByRole('link', { name: /Book requests/ })
    .click();
  const request = page.getByRole('listitem').filter({ hasText: TITLE });
  await expect(request).toContainText('by Nimra Ahmed · 2 copies');
  await request.getByLabel('Note for staff').fill('Supplier has it, Rs 1,450');
  await request.getByRole('button', { name: /^Mark found/ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toHaveCount(0);
  await page.getByRole('link', { name: /^Found/ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toBeVisible();
});
