import { sql } from './db';
import { expect, test } from './fixtures';
import { enrolledStaff } from './staff';

// Discount codes end to end: staff create one, a shopper applies it in the cart and orders with it, staff see it used
// and switch it off. It runs after the store's other tests (it takes stock), and cleans up.

test.describe.configure({ mode: 'serial' });
const run = Date.now();
const CODE = `E2E${String(run).slice(-8)}`;

const cleanUp = () =>
  sql(`UPDATE "Edition" e SET "stockQty" = e."stockQty" + taken.n
         FROM (SELECT i."editionId", sum(i."stockTaken") AS n FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
               WHERE o.status <> 'CANCELLED' AND o."customerName" LIKE 'E2E discount shopper%' GROUP BY i."editionId") AS taken
         WHERE taken."editionId" = e.id;
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E discount shopper%';
       DELETE FROM "Coupon" WHERE code LIKE 'E2E%';`);
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

test('staff create a discount code', async ({ page }) => {
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Discounts' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discounts');
  await page.getByLabel('Code', { exact: true }).fill(CODE.toLowerCase());
  await page.getByLabel('Percent off (%)').fill('10');
  await page.getByLabel('Uses per customer (optional)').fill('1');
  await page.getByRole('button', { name: 'Create code' }).click();
  await expect(page.getByRole('status').filter({ hasText: `${CODE} is ready` })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: CODE });
  await expect(row).toContainText('10% off');
  await expect(row).toContainText('Active');
});

test('a shopper applies it in the cart, and orders with it', async ({ page }) => {
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/cart');
  const summary = page.getByRole('complementary', { name: 'Order summary' });
  const total = async () =>
    (await summary
      .getByText(/^Rs [\d,]+$/)
      .last()
      .textContent())!;
  const before = await total();

  // A code the shop doesn't have: said, and nothing taken off.
  await summary.getByText('Have a discount code?').click();
  await summary.getByLabel('Discount code').fill('NOSUCH123');
  await summary.getByRole('button', { name: 'Apply' }).click();
  await expect(summary.getByRole('alert')).toHaveText('That code isn’t valid. Check it and try again.');

  await summary.getByLabel('Discount code').fill(CODE.toLowerCase());
  await summary.getByRole('button', { name: 'Apply' }).click();
  await expect(summary).toContainText(`Code ${CODE}: 10% off`);
  await expect(summary).toContainText(`Discount (${CODE})`);
  await expect.poll(total).not.toBe(before);

  await page.goto('/checkout');
  await page.getByLabel('Mobile number').fill(`03${String(run).slice(-9)}`);
  await page.getByLabel('Full name').fill('E2E discount shopper');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  const checkoutSummary = page.getByRole('complementary', { name: 'Order summary' });
  await expect(checkoutSummary).toContainText(`Discount (${CODE})`);

  // At checkout too: the box sits inside the checkout's form, and Enter or Apply in it never places the order.
  await checkoutSummary.getByRole('button', { name: `Remove code ${CODE}` }).click();
  await checkoutSummary.getByText('Have a discount code?').click();
  await checkoutSummary.getByLabel('Discount code').fill('NOSUCH456');
  await checkoutSummary.getByLabel('Discount code').press('Enter');
  // Said, though the prices reloaded meanwhile.
  await expect(checkoutSummary.getByRole('alert').filter({ hasText: 'That code isn’t valid' })).toBeVisible();
  await expect(page).toHaveURL('/checkout');
  await checkoutSummary.getByLabel('Discount code').fill(CODE);
  await checkoutSummary.getByLabel('Discount code').press('Enter');
  await expect(checkoutSummary).toContainText(`Discount (${CODE})`);
  await expect(page).toHaveURL('/checkout');

  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  await expect(page.getByText(`Discount (${CODE})`)).toBeVisible();
  // Used: the cart starts without it next time.
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/cart');
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Have a discount code?');
});

test('staff see it used, and switch it off', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto('/admin/discounts');
  const row = page.getByRole('row').filter({ hasText: CODE });
  await expect(row.getByRole('cell').nth(3)).toHaveText('1');
  await row.getByRole('link', { name: `Edit ${CODE}` }).click();
  await expect(page.getByRole('heading', { name: `Edit ${CODE}` })).toBeVisible();
  await expect(page.getByText('Orders have used it, so it stays')).toBeVisible();
  await page.getByLabel('Customers can use it').uncheck();
  await page.getByRole('button', { name: 'Save code' }).click();
  await expect(page.getByText(`Saved. ${CODE} works as set now.`)).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: CODE })).toContainText('Switched off');
});
