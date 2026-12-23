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

// Also the request counts (per number and per address: every run comes from one address), so re-runs don't hit them.
// The gift-wrapped order's copies go back first (as in checkout.spec.ts), then the order.
const cleanUp = () =>
  sql(`UPDATE "Edition" e SET "stockQty" = e."stockQty" + taken.n
         FROM (SELECT i."editionId", sum(i."stockTaken") AS n FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
               WHERE o.status <> 'CANCELLED' AND o."customerName" LIKE 'E2E gift shopper%' GROUP BY i."editionId") AS taken
         WHERE taken."editionId" = e.id;
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E gift shopper%';
       DELETE FROM "HelpPage"; DELETE FROM "StoreSettings";
       DELETE FROM "BookRequest" WHERE title LIKE 'E2E requested book%';
       DELETE FROM "RateLimit" WHERE key LIKE 'request:%';`);
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

test('staff set the store’s hours and publish the returns page', async ({ page }) => {
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Store details' }).click();
  // How customers can pay, as the store offers it now, with where each is changed.
  const cod = page.getByRole('row', { name: /^Cash on delivery/ });
  await expect(cod.getByText('On', { exact: true })).toBeVisible();
  await expect(cod.getByRole('link', { name: 'Delivery zones' })).toHaveAttribute('href', '/admin/delivery-zones');
  await expect(page.getByRole('row', { name: /^JazzCash/ })).toContainText('Waits for the merchant account');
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

test('a request filled in from a search starts the next request blank', async ({ page }) => {
  const title = `E2E requested book prefill ${run}`;
  await page.goto(`/request-a-book?title=${encodeURIComponent(title)}`);
  await expect(page.getByLabel(/Book title/)).toHaveValue(title);
  await page.getByLabel(/Mobile number/).fill(`03${String(run + 1).slice(-9)}`);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeFocused();
  await page.getByRole('button', { name: 'Request another book' }).click();
  await expect(page.getByLabel(/Book title/)).toHaveValue('');
});

test('a shopper asks for a book, and staff mark it found', async ({ page }) => {
  await page.goto('/request-a-book');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Enter the title')).toBeVisible();
  await expect(page.getByLabel(/Book title/)).toBeFocused();

  // Fixed, but another field wrong: focus goes to the field wrong now, not the one from the last try. On a slow phone
  // (the CPU slowed 6 times here), React can draw the new errors after the next frame.
  await page.getByLabel(/Book title/).fill(TITLE);
  await page.getByLabel(/Mobile number/).fill('123');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByLabel(/Mobile number/)).toBeFocused();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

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

test('staff offer gift wrap; a shopper adds it at checkout, and the order, its total and the admin show it', async ({
  page,
  browser,
}) => {
  await enrolledStaff(page);
  await page.goto('/admin/settings');
  await page.getByLabel('Gift wrap (Rs)').fill('150');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByText('Saved. The store shows these within a minute.')).toBeVisible();

  const shopper = await browser.newPage();
  await shopper.goto('/books/peer-e-kamil');
  await shopper.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await expect(shopper.getByRole('dialog', { name: 'Added to your cart' })).toBeVisible();
  await shopper.goto('/checkout');
  await shopper.getByLabel('Mobile number').fill(`03${String(Date.now()).slice(-9)}`);
  await shopper.getByLabel('Full name').fill('E2E gift shopper');
  await shopper.getByLabel('City').selectOption('Lahore');
  await shopper.getByLabel('Area').fill('Gulberg III');
  await shopper.getByLabel('House, street and block').fill('House 12, Street 4');
  const summary = shopper.getByRole('complementary', { name: 'Order summary' });
  await expect(summary).toContainText('Delivery to Lahore');
  const before = await shopper.getByRole('button', { name: /^Place order · Rs/ }).textContent();
  await shopper.getByLabel('Gift wrap this order (Rs 150)').check();
  await expect(summary).toContainText('Gift wrapRs 150');
  // The total on the button goes up by the fee.
  const rupees = (text: string | null) => Number(text!.match(/Rs ([\d,]+)/)![1]!.replaceAll(',', ''));
  await expect(async () =>
    expect(rupees(await shopper.getByRole('button', { name: /^Place order · Rs/ }).textContent())).toBe(
      rupees(before) + 150,
    ),
  ).toPass();
  await shopper.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(shopper).toHaveURL(/\/orders\/\d+\?t=[A-Za-z0-9_-]+$/);
  await expect(shopper.getByText('Gift wrapRs 150')).toBeVisible();
  const number = (await shopper.getByText(/^Order RP-\d+/).textContent())!.match(/RP-(\d+)/)![1]!;
  await shopper.close();

  // Staff see it in the list, and on the order for whoever packs it.
  await page.goto(`/admin/orders?view=all&q=RP-${number}`);
  const row = page.getByRole('row', { name: new RegExp(`RP-${number}`) });
  await expect(row.getByText('Gift wrap')).toBeVisible();
  await row.getByRole('link', { name: `RP-${number}` }).click();
  await expect(page.getByText('Gift wrap this order: the customer asked for it (Rs 150).')).toBeVisible();
});
