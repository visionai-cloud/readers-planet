import { expect, test } from './fixtures';
import { sql } from './db';
import { enrolledStaff } from './staff';

// Paying by bank transfer, end to end: staff add the shop's account, a shopper orders and sends the receipt, staff
// open it and mark the payment received. It runs after the store's other tests (it takes stock), and cleans up.

test.describe.configure({ mode: 'serial' });
const run = Date.now();
const bank = `E2E Bank ${run}`;

const cleanUp = () =>
  // The copies each of this test's orders took, added up per edition first: an UPDATE … FROM applies one matching row
  // per edition, so two orders for the same book would give back only one's. Cancelled orders gave theirs back already.
  sql(`UPDATE "Edition" e SET "stockQty" = e."stockQty" + taken.n
         FROM (SELECT i."editionId", sum(i."stockTaken") AS n FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
               WHERE o.status <> 'CANCELLED' AND o."customerName" LIKE 'E2E bank shopper%' GROUP BY i."editionId") AS taken
         WHERE taken."editionId" = e.id;
       DELETE FROM "Payment" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%');
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%';
       DELETE FROM "BankAccount" WHERE "bankName" LIKE 'E2E Bank%';`);
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

let orderUrl = '';

test('staff add the shop’s bank account', async ({ page }) => {
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Bank accounts' }).click();
  const add = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Add a bank account' }) });
  await add.getByLabel('Account title').fill('Readers Planet');
  await add.getByLabel('Bank', { exact: true }).fill(bank);
  await add.getByLabel('Account number').fill('0123 4567 8901');
  await add.getByLabel('IBAN (optional)').fill('pk36 scbl 0000 0011 2345 6702');
  await add.getByRole('button', { name: 'Add account' }).click();
  await expect(page.getByRole('heading', { name: `${bank}, 0123 4567 8901` })).toBeVisible();
});

test('a shopper pays by bank transfer and sends the receipt', async ({ page }) => {
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await page.getByLabel('Mobile number').fill(`03${String(run).slice(-9)}`);
  await page.getByLabel('Full name').fill('E2E bank shopper');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  await page.getByRole('radio', { name: /^Bank transfer/ }).check();
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();

  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  orderUrl = page.url();
  const pay = page.getByRole('region', { name: 'Pay by bank transfer' });
  await expect(pay.getByRole('list', { name: 'Our bank accounts' })).toContainText(bank);
  await expect(pay).toContainText('PK36 SCBL 0000 0011 2345 6702');
  await expect(page.getByText('Waiting for your bank transfer')).toBeVisible();
  // 48 hours to pay, in Pakistan time, with its weekday.
  await expect(pay).toContainText(
    /Send the receipt by \w{3} \d{1,2} \w{3}, \d{1,2}:\d{2} [ap]m\. After that the order is cancelled/,
  );

  await pay.getByLabel('Send the receipt').setInputFiles({
    name: 'receipt.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2_000, 3)]),
  });
  await expect(pay.getByRole('status')).toHaveText(/^Receipt sent\. We’re checking it/);
  await expect(page.getByText('We’re checking your receipt').first()).toBeVisible();
});

test('staff open the receipt and mark the payment received, which confirms the order', async ({ page }) => {
  const number = new URL(orderUrl).pathname.split('/').pop();
  await enrolledStaff(page);
  await page.goto('/admin/orders?view=to-verify');
  await page.getByRole('link', { name: `RP-${number}` }).click();

  const receipt = page.getByRole('link', { name: /^View receipt/ });
  const href = await receipt.getAttribute('href');
  const opened = await page.request.get(href!);
  expect(opened.status()).toBe(200);
  expect(opened.headers()['content-type']).toBe('image/jpeg');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Payment received: confirm order' }).click();
  // The order's own state, in the page (the side menu always has a "To ship" link): saved before leaving.
  await expect(page.getByRole('main').getByText('To ship', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Payment received: confirm order' })).toHaveCount(0);

  await page.goto(orderUrl);
  await expect(page.getByText('Paid: we’re packing your books')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Pay by bank transfer' })).toHaveCount(0);
});

test('a bank account hidden during checkout stops being offered, and the shopper can pay on delivery', async ({
  page,
}) => {
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await page.getByLabel('Mobile number').fill(`03${String(run + 1).slice(-9)}`);
  await page.getByLabel('Full name').fill('E2E bank shopper, hidden account');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  await page.getByRole('radio', { name: /^Bank transfer/ }).check();
  // Staff hide the shop's account while the shopper fills in the form.
  await sql(`UPDATE "BankAccount" SET "isActive" = false WHERE "bankName" = '${bank}'`);

  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page.getByText('Bank transfer isn’t available right now.')).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Bank transfer/ })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /^Cash on delivery/ })).toBeChecked();
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
});
