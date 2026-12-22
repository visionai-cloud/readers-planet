import { expect, test } from './fixtures';
import type { APIRequestContext } from '@playwright/test';
import { sql } from './db';
import { enrolledStaff } from './staff';

// Staff work orders end to end: confirm, ship, deliver, cancel; and set a delivery fee. It runs after the store's other
// tests (it takes stock), and puts back what it changed. Its zone is its own (a made-up city), so the checkout test
// running beside it never sees a fee change.

test.describe.configure({ mode: 'serial' });
const run = Date.now();

const cleanUp = () =>
  // The copies each of this test's orders took, added up per edition first: an UPDATE … FROM applies one matching row
  // per edition, so two orders for the same book would give back only one's. Cancelled orders gave theirs back already.
  sql(`UPDATE "Edition" e SET "stockQty" = e."stockQty" + taken.n
         FROM (SELECT i."editionId", sum(i."stockTaken") AS n FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
               WHERE o.status <> 'CANCELLED' AND o."customerName" LIKE 'E2E admin order%' GROUP BY i."editionId") AS taken
         WHERE taken."editionId" = e.id;
       DELETE FROM "Shipment" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerName" LIKE 'E2E admin order%');
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E admin order%';
       DELETE FROM "ShippingZone" WHERE name LIKE 'E2E zone%';`);
// Before too: a run that was killed leaves its orders behind.
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

/** An order placed the way a shopper places one, for a book of the sample catalog. */
async function placeOrder(request: APIRequestContext, name: string, n: number) {
  const book = await (await request.get('/api/v1/works/atomic-habits')).json();
  const res = await request.post('/api/v1/orders', {
    data: {
      checkoutId: crypto.randomUUID(),
      items: [{ editionId: book.editions[0].id, quantity: 1 }],
      customerName: name,
      phone: `03${String(run + n).slice(-9)}`,
      city: 'Lahore',
      area: 'Gulberg III',
      line1: 'House 12, Street 4',
      paymentMethod: 'COD',
    },
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { number: number }).number;
}

test('staff confirm an order with the customer, ship it, and mark it delivered', async ({ page }) => {
  const number = await placeOrder(page.request, 'E2E admin order one', 1);
  await enrolledStaff(page);
  await expect(page.getByRole('list', { name: 'Waiting for you' })).toContainText('to confirm by phone');
  // The home's figures, the design's eight.
  await expect(page.getByRole('list', { name: 'Figures' }).getByRole('listitem')).toHaveCount(8);
  await expect(page.getByRole('list', { name: 'Figures' })).toContainText('COD confirmed');

  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'COD confirmation' }).click();
  await expect(page.getByRole('link', { name: 'To confirm', exact: false })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: `RP-${number}` }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`RP-${number}`);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveText(`Orders / RP-${number}`);
  // What the customer's number has ordered before: a fresh number each run, so this is their first.
  await expect(page.getByRole('list', { name: 'Other orders from this number' })).toHaveText('First order');
  await expect(page.getByRole('link', { name: /^WhatsApp/ })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/92\d{10}\?text=/,
  );
  await expect(page.getByText('From the shelf')).toBeVisible();

  // A call that didn't settle it: on the timeline, and counted in the COD queue.
  const call = page.getByRole('group', { name: 'The call didn’t settle it?' });
  await call.getByLabel('What they said (optional)').fill('Rang twice');
  await call.getByRole('button', { name: 'No answer' }).click();
  await expect(call.getByText('Saved: No answer.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'What has happened to this order' })).toContainText(
    'No answer: Rang twice',
  );
  await page.goBack();
  await page.reload();
  const queued = page.getByRole('row').filter({ hasText: `RP-${number}` });
  await expect(queued).toContainText('1 call');
  await expect(queued).toContainText('No answer');
  await queued.getByRole('link', { name: `RP-${number}` }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`RP-${number}`);

  // A colleague confirms it in another tab first: this tab's Confirm says what happened, and shows the order now.
  const colleague = await page.context().newPage();
  await colleague.goto(page.url());
  await colleague.getByLabel('Note (optional)').fill('Confirmed on WhatsApp');
  await colleague.getByRole('button', { name: 'Confirm order' }).click();
  // The order's own state, in the page (the side menu always has a "To ship" link): it shows only once the
  // confirmation is saved, so the tab closes after it.
  await expect(colleague.getByRole('main').getByText('To ship', { exact: true })).toBeVisible();
  await colleague.close();

  await page.getByRole('button', { name: 'Confirm order' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'This order changed since you opened it.' })).toBeVisible();
  await expect(page.getByRole('main').getByText('To ship', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'What has happened to this order' })).toContainText(
    'Confirmed on WhatsApp',
  );

  await page.getByLabel('Courier').fill('TCS');
  await page.getByLabel('Tracking number (optional)').fill(`E2E${run}`);
  await page.getByRole('button', { name: 'Mark shipped' }).click();
  await expect(page.getByText('Shipped', { exact: true })).toBeVisible();
  // In the shipment, and in the timeline.
  await expect(page.getByText(`TCS · E2E${run}`)).toHaveCount(2);

  await page.getByRole('button', { name: 'Mark delivered, cash collected' }).click();
  // The state, and the timeline's step (with "Cash collected" under it).
  await expect(page.getByText('Delivered', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('list', { name: 'What has happened to this order' })).toContainText('Cash collected');
  await expect(page.getByText('Total, paid')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mark|^Confirm|^Cancel/ })).toHaveCount(0);
});

test('staff filter the list to ship, print packing slips for two orders and hand them to a courier', async ({
  page,
}) => {
  const first = await placeOrder(page.request, 'E2E admin order bulk', 4);
  const second = await placeOrder(page.request, 'E2E admin order bulk', 5);
  // Both confirmed with the customer already.
  sql(`UPDATE "Order" SET status = 'CONFIRMED', "confirmedAt" = now() WHERE number IN (${first}, ${second})`);
  await enrolledStaff(page);
  await page.goto('/admin/orders?view=to-ship');
  await page.getByPlaceholder('City').fill('lahore');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL('/admin/orders?view=to-ship&city=lahore');

  for (const n of [first, second]) await page.getByRole('checkbox', { name: `Select RP-${n}` }).check();
  const bar = page.getByRole('region', { name: 'Orders ticked' });
  await expect(bar).toContainText('2 orders ticked');

  const [slips] = await Promise.all([
    page.waitForEvent('popup'),
    bar.getByRole('button', { name: 'Print packing slips' }).click(),
  ]);
  await expect(slips.getByRole('article')).toHaveCount(2);
  await expect(slips.getByRole('article', { name: `Packing slip RP-${first}` })).toContainText(
    /Collect Rs [\d,]+ cash on delivery/,
  );
  await slips.close();

  await bar.getByLabel('Courier').fill('TCS');
  await bar.getByRole('button', { name: 'Hand to courier' }).click();
  await expect(page.getByText('2 handed to TCS.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: `Select RP-${first}` })).toHaveCount(0);
  // The orders handed over left the list, and with them the ticks.
  await expect(bar).toBeHidden();
});

test('staff find a customer by phone and see their orders, spend and account', async ({ page }) => {
  // Two orders from one number, one of them delivered.
  const delivered = await placeOrder(page.request, 'E2E admin order customer', 6);
  const open = await placeOrder(page.request, 'E2E admin order customer', 6);
  sql(`UPDATE "Order" SET status = 'COMPLETED', "fulfilmentStatus" = 'DELIVERED' WHERE number = ${delivered}`);
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Customers', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Customers');
  await page.getByLabel('Search', { exact: true }).fill(`03${String(run + 6).slice(-9)}`);
  await page.getByRole('button', { name: 'Search' }).click();

  const row = page.getByRole('row').filter({ hasText: 'E2E admin order customer' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'E2E admin order customer' }).click();
  const panel = page.getByRole('complementary', { name: 'Customer details' });
  await expect(panel.getByRole('heading', { name: 'E2E admin order customer' })).toBeFocused();
  await expect(panel).toContainText('2 orders · 1 delivered');
  await expect(panel).toContainText('Guest, no account');

  await panel.getByRole('link', { name: /^View orders/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Orders');
  for (const n of [delivered, open]) await expect(page.getByRole('link', { name: `RP-${n}` })).toBeVisible();
});

test('staff export a list of orders as a CSV file', async ({ page }) => {
  const number = await placeOrder(page.request, 'E2E admin order export', 3);
  await enrolledStaff(page);
  await page.goto('/admin/orders?view=all');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Export CSV of this list' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^orders-all-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await (await import('node:fs/promises')).readFile((await download.path())!, 'utf8');
  expect(csv).toMatch(/^\uFEFFOrder,Placed,Customer,Phone,City,Books,Total \(Rs\),Payment,Paid,Status,Delivery\r\n/);
  expect(csv).toContain(`RP-${number},`);
});

test('staff cancel an order with a reason, and find orders by number', async ({ page }) => {
  const number = await placeOrder(page.request, 'E2E admin order two', 2);
  await enrolledStaff(page);
  await page.goto('/admin/orders');
  await page.getByLabel('Search', { exact: true }).fill(`RP-${number}`);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: `RP-${number}` }).click();

  await page.getByText('Cancel this order').click();
  await page.getByLabel('Why is it cancelled?').fill('Customer ordered by mistake');
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('list', { name: 'What has happened to this order' })).toContainText(
    'Customer ordered by mistake',
  );
});

test('staff add a delivery zone and change its fee, and checkout charges it at once', async ({ page }) => {
  const city = `E2E Town ${run}`;
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Delivery zones' }).click();
  const add = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Add a zone', exact: true }) });
  await add.getByLabel('Zone name').fill(`E2E zone ${run}`);
  await add.getByLabel('Cities').fill(city);
  await add.getByLabel('First kilo (Rs)').fill('150');
  await add.getByLabel('Each kilo after that (Rs)').fill('50');
  await add.getByLabel('Delivery, fastest (days)').fill('2');
  await add.getByLabel('Delivery, slowest (days)').fill('3');
  await add.getByRole('button', { name: 'Add zone' }).click();

  const zone = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: `E2E zone ${run}`, exact: true }) });
  await zone.getByLabel('First kilo (Rs)').fill('175');
  await zone.getByRole('button', { name: 'Save zone' }).click();
  await expect(zone.getByRole('status')).toHaveText('Saved. Checkout charges this now.');

  const book = await (await page.request.get('/api/v1/works/atomic-habits')).json();
  const quote = await (
    await page.request.post('/api/v1/checkout/quote', {
      data: { items: [{ editionId: book.editions[0].id, quantity: 1 }], city },
    })
  ).json();
  expect(quote.delivery).toMatchObject({ city, feePaisa: 17_500, etaMinDays: 2, etaMaxDays: 3 });
});
