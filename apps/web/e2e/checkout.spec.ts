// Its own client address (fixtures.ts): its deliberate tracking miss never counts against another test or run.
import { expect, test } from './fixtures';
import { sql } from './db';
import { watchForErrors } from './errors';

// A shopper buys with cash on delivery, end to end. It runs after the store's other tests (it takes stock, which
// they check), and puts back what it took.

test.describe.configure({ mode: 'serial' });
// A fresh number each run: the API takes at most 5 orders an hour from one number.
const phone = `03${String(Date.now()).slice(-9)}`;

const cleanUp = () =>
  // The copies each of this test's orders took, added up per edition first: an UPDATE … FROM applies one matching row
  // per edition, so two orders for the same book would give back only one's. Cancelled orders gave theirs back already.
  sql(`UPDATE "Edition" e SET "stockQty" = e."stockQty" + taken.n
         FROM (SELECT i."editionId", sum(i."stockTaken") AS n FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
               WHERE o.status <> 'CANCELLED' AND o."customerName" LIKE 'E2E shopper%' GROUP BY i."editionId") AS taken
         WHERE taken."editionId" = e.id;
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E shopper%';`);
test.afterAll(cleanUp);

test('a shopper adds a book, checks out with cash on delivery, and sees the order', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  // The design's "Added to your cart" sheet, with the way to the cart.
  const added = page.getByRole('dialog', { name: 'Added to your cart' });
  await expect(added).toContainText('Atomic Habits');

  // The sheet is modal: its own link carries the count (the header's is behind it).
  await added.getByRole('link', { name: 'View cart (1)' }).click();
  await expect(page.getByRole('link', { name: 'Cart, 1 book' })).toBeVisible();
  await expect(page).toHaveURL('/cart');
  const line = page.getByRole('list', { name: 'Books in your cart' }).getByRole('listitem');
  await expect(line).toContainText('Atomic Habits');
  await expect(line).toContainText('Rs 1,095');
  await page.getByRole('button', { name: 'One more Atomic Habits' }).click();
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Subtotal (2 books)Rs 2,190');

  await page.getByRole('link', { name: 'Checkout' }).click();
  await expect(page).toHaveURL('/checkout');
  // Nothing filled in: each field says what it needs.
  await page.getByRole('button', { name: /^Place order/ }).click();
  await expect(page.getByText('Enter a mobile number, like 0300 1234567')).toBeVisible();
  await expect(page.getByLabel('Mobile number')).toBeFocused();

  await page.getByLabel('Mobile number').fill(phone);
  await page.getByLabel('Full name').fill('E2E shopper');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  const summary = page.getByRole('complementary', { name: 'Order summary' });
  await expect(summary).toContainText('Delivery to Lahore');
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();

  await expect(page).toHaveURL(/\/orders\/\d+\?t=[A-Za-z0-9_-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thank you, E2E. Your order is placed.');
  await expect(page.getByText(/^Order RP-\d+ · Cash on delivery/)).toBeVisible();
  await expect(page.getByText(`0${phone.slice(1, 4)} •••• ${phone.slice(-3)}`).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cart, empty' })).toBeVisible();

  const steps = page.getByRole('list', { name: 'Where your order is' });
  await expect(steps.getByRole('listitem')).toHaveText([
    /^Order placed \(done\)/,
    /^Confirmed with you \(now\)We’ll call or WhatsApp you/,
    /^With the courier \(to come\)/,
    /^Delivered \(to come\)You pay the rider/,
  ]);
  const number = (await page.getByText(/^Order RP-\d+/).textContent())!.match(/RP-(\d+)/)![1]!;
  // Cash on delivery: the customer can confirm first, on WhatsApp.
  await expect(
    page
      .getByRole('region', { name: 'One step left: confirm on WhatsApp' })
      .getByRole('link', { name: 'Confirm on WhatsApp' }),
  ).toHaveAttribute(
    'href',
    `https://wa.me/923001234567?text=${encodeURIComponent(`Hi Readers Planet, I confirm my order RP-${number}.`)}`,
  );
  await expect(page.getByRole('link', { name: 'Track this order' })).toHaveAttribute(
    'href',
    `/track?number=RP-${number}`,
  );
  expect(errors).toEqual([]);

  // Found again with its number and phone, from the footer's Track your order.
  const orderPage = page.url();
  await page.getByRole('contentinfo').getByRole('link', { name: 'Track your order' }).click();
  await expect(page).toHaveURL('/track');
  await page.getByLabel('Order number').fill(`RP-${number}`);
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByRole('button', { name: 'Find my order' }).click();
  await expect(page.getByRole('heading', { level: 2, name: `Order RP-${number}` })).toBeFocused();
  await expect(page.getByText(/^For E2E, to Gulberg III, Lahore/)).toBeVisible();
  await page.getByLabel('Mobile number').fill('0300 0000000');
  await page.getByRole('button', { name: 'Find my order' }).click();
  // In the form: Next's route announcer is an alert too.
  await expect(page.locator('form').getByRole('alert')).toHaveText(
    'No order matches that number and phone. Check both against your order confirmation.',
  );
  await page.goto(orderPage);

  // The link is the key: without it there is no order to see.
  const url = new URL(page.url());
  const res = await page.goto(`${url.pathname}?t=wrong`);
  expect(res?.status()).toBe(404);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a cart that can’t be ordered says so beside Place order, which waits until it is fixed', async ({ page }) => {
    // 10 copies, the most one order takes: more than the sample catalog keeps of Home Fire (4), whatever earlier runs
    // have left.
    await page.goto('/books/home-fire');
    for (let n = 1; n < 10; n++) await page.getByRole('button', { name: 'One more copy' }).click();
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Added to your cart' })
      .getByRole('link', { name: /View cart/ })
      .click();

    const line = page.getByRole('list', { name: /Books in your cart/ }).getByRole('listitem');
    await expect(line).toContainText(/Only \d+ left/);
    await expect(page.getByRole('button', { name: 'Checkout' }).last()).toBeDisabled();

    await page.goto('/checkout');
    // The fixed bar's button comes first; the summary's own is at the end of the page.
    const placeOrder = page.getByRole('button', { name: 'Place order', exact: true });
    const bar = placeOrder.first();
    await expect(placeOrder).toHaveCount(2);
    await expect(placeOrder.nth(0)).toBeDisabled();
    await expect(placeOrder.nth(1)).toBeDisabled();
    // The reason sits in the bar at the foot of the screen, next to the button.
    await expect(bar.locator('..')).toContainText('Some books in your cart can’t be ordered as they are.');

    // Fixed in the cart: Place order works again.
    await page.goto('/cart');
    await page.getByRole('button', { name: /^Change to \d+$/ }).click();
    await page.goto('/checkout');
    await expect(page.getByRole('button', { name: 'Place order', exact: true }).first()).toBeEnabled();
  });
});
