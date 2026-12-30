import { expect, test } from './fixtures';
import { sql } from './db';
import { enrolledStaff } from './staff';

// Paying by bank transfer, end to end: staff add the shop's account, a shopper orders and sends the receipt, staff
// open it and mark the payment received; a number whose parcels came back twice must pay this way. It runs after the store's other tests (it takes stock), and cleans up.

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
       DELETE FROM "PrepayRule" WHERE phone IN (SELECT phone FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%');
       DELETE FROM "CustomerNote" WHERE phone IN (SELECT phone FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%');
       DELETE FROM "Shipment" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%');
       DELETE FROM "Payment" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%');
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E bank shopper%';
       DELETE FROM "BankAccount" WHERE "bankName" LIKE 'E2E Bank%';`);
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

let orderUrl = '';
/** The number whose parcels come back, in the prepay tests. */
const returnsPhone = `0345${String(run).slice(-7)}`;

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
  // The order's own state, in the page (the side menu always has a "To ship" link): it shows only once the
  // payment is saved, so the page is left after it.
  await expect(page.getByRole('main').getByText('To ship', { exact: true })).toBeVisible();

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
  await expect(page.getByRole('alert').filter({ hasText: 'Bank transfer isn’t available right now.' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Bank transfer/ })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /^Cash on delivery/ })).toBeChecked();
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
});

test('a number whose parcels came back twice pays first: checkout offers it bank transfer only', async ({ page }) => {
  // Two orders worked through to their return, then a checkout.
  test.setTimeout(90_000);
  const phone = returnsPhone;
  // The test before hid the shop's account: shown again, so bank transfer is offered.
  sql(`UPDATE "BankAccount" SET "isActive" = true WHERE "bankName" = '${bank}'`);
  const book = await (await page.request.get('/api/v1/works/atomic-habits')).json();
  const placeCod = async () => {
    const res = await page.request.post('/api/v1/orders', {
      data: {
        checkoutId: crypto.randomUUID(),
        items: [{ editionId: book.editions[0].id, quantity: 1 }],
        customerName: 'E2E bank shopper returns',
        phone,
        city: 'Lahore',
        area: 'Gulberg III',
        line1: 'House 12, Street 4',
        paymentMethod: 'COD',
      },
    });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { number: number }).number;
  };
  const parcels = [await placeCod(), await placeCod()];

  // Staff send each, and mark it returned when the courier brings it back.
  await enrolledStaff(page);
  for (const [i, number] of parcels.entries()) {
    await page.goto(`/admin/orders?view=all&q=RP-${number}`);
    await page.getByRole('link', { name: `RP-${number}` }).click();
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await page.getByLabel('Courier').fill('TCS');
    await page.getByRole('button', { name: 'Mark shipped' }).click();
    await page.getByText('The parcel came back').click();
    await page.getByLabel('What happened?').fill(i === 0 ? 'Refused at the door' : 'Not home after three tries');
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Mark returned' }).click();
    const timeline = page.getByRole('list', { name: 'What has happened to this order' });
    await expect(timeline).toContainText('Parcel came back');
  }
  // The second order's page: the number's first refusal is beside the customer's name (a refusal, not a cancellation).
  const history = page.getByRole('list', { name: 'Other orders from this number' });
  await expect(history).toContainText('1 refused at the door');
  await expect(history).not.toContainText('cancelled');

  await page.goto(`/admin/customers?q=${phone}`);
  await expect(page.getByRole('row').filter({ hasText: 'E2E bank shopper returns' })).toContainText('Prepay only');

  // The number's next order: cash on delivery is refused, and bank transfer chosen for the next try.
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByLabel('Full name').fill('E2E bank shopper returns');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(
    page.getByText(
      'Cash on delivery isn’t available for this number, as earlier parcels to it came back to us. Pay by bank transfer instead.',
    ),
  ).toBeVisible();
  const cod = page.getByRole('radio', { name: /^Cash on delivery/ });
  await expect(cod).toBeDisabled();
  // The option itself doesn't say why (staff may have chosen); the message beside Place order does.
  await expect(cod).toHaveAccessibleName('Cash on delivery Not available for this number: pay by bank transfer.');
  await expect(page.getByRole('radio', { name: /^Bank transfer/ })).toBeChecked();

  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  await expect(page.getByText('Waiting for your bank transfer')).toBeVisible();
});

test('staff lift Prepay only for that number, and it pays on delivery again', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto(`/admin/customers?q=${returnsPhone}`);
  await page.getByRole('button', { name: 'E2E bank shopper returns' }).click();
  const panel = page.getByRole('complementary', { name: 'Customer details' });
  const prepay = panel.getByRole('checkbox', { name: 'Prepay only (no cash on delivery)' });
  await expect(prepay).toBeChecked();
  await expect(panel).toContainText('Set by itself after 2 refused parcels.');
  await prepay.uncheck();
  await expect(panel).toContainText(/Lifted by E2E Staff on \d{1,2} \w{3} \d{4}: pays on delivery again/);
  await expect(prepay).not.toBeChecked();
  // The refreshed list is in (the badge comes from it): focus stays on the switch, not sent back to the name.
  await expect(panel.getByText('Prepay only', { exact: true })).toHaveCount(0);
  await expect(prepay).toBeFocused();

  // The shopper's next order: cash on delivery is offered and taken.
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await page.getByLabel('Mobile number').fill(returnsPhone);
  await page.getByLabel('Full name').fill('E2E bank shopper returns');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  await expect(page.getByRole('radio', { name: /^Cash on delivery/ })).toBeChecked();
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  await expect(page.getByText(/^Order RP-\d+, cash on delivery/)).toBeVisible();
});

test('staff write notes on that customer, and whoever opens one of their orders reads them', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto(`/admin/customers?q=${returnsPhone}`);
  await page.getByRole('button', { name: 'E2E bank shopper returns' }).click();
  const panel = page.getByRole('complementary', { name: 'Customer details' });
  const notes = panel.getByLabel('Notes', { exact: true });
  await expect(panel).toContainText('Only staff see notes: here, and on this customer’s orders.');
  await notes.fill('Refused twice in December.\nCall after 5 pm.');

  // Leaving with the notes unsaved asks first; staying keeps them.
  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.dismiss();
  });
  await panel.getByRole('link', { name: /^View orders/ }).click();
  expect(asked).toBe('Discard your unsaved changes?');
  await expect(page).toHaveURL(/\/admin\/customers/);
  await expect(notes).toHaveValue('Refused twice in December.\nCall after 5 pm.');

  await panel.getByRole('button', { name: 'Save notes' }).click();
  await expect(panel.getByRole('status')).toHaveText('Notes saved');
  await expect(panel).toContainText(/Last changed by E2E Staff on \d{1,2} \w{3} \d{4}\./);
  await expect(notes).toHaveValue('Refused twice in December.\nCall after 5 pm.');

  // Saved: following a link no longer asks.
  await panel.getByRole('link', { name: /^View orders/ }).click();
  await page
    .getByRole('link', { name: /^RP-\d+$/ })
    .first()
    .click();
  const customer = page.locator('section', { has: page.getByRole('heading', { name: 'Customer', exact: true }) });
  await expect(customer.getByRole('heading', { name: 'Staff notes on this customer' })).toBeVisible();
  await expect(customer).toContainText('Refused twice in December.');
  await expect(customer).toContainText(/Last changed by E2E Staff on \d{1,2} \w{3} \d{4}\./);

  // Cleared from the customer's panel: gone from their orders.
  await customer.getByRole('link', { name: 'Change them on Customers' }).click();
  await page.getByRole('button', { name: 'E2E bank shopper returns' }).click();
  await notes.fill('');
  await panel.getByRole('button', { name: 'Save notes' }).click();
  await expect(panel.getByRole('status')).toHaveText('Notes cleared');
  await page.goBack();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Staff notes on this customer' })).toHaveCount(0);
});
