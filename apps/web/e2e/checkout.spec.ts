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
  // On sale: what the sale prices take off.
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('You saveRs 730');

  await page.getByRole('link', { name: 'Checkout' }).click();
  await expect(page).toHaveURL('/checkout');
  // The checkout's own quiet header and footer (design: Checkout.dc.html): no search or menus to wander off to.
  await expect(page.getByRole('banner')).toContainText('Secure checkout');
  await expect(page.getByRole('search')).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Delivery and charges' })).toBeVisible();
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
  await expect(page.getByText(/^Order RP-\d+, cash on delivery, Rs [\d,]+$/)).toBeVisible();
  // The parcel, closed and stamped, with its label; and the books on the slip.
  const parcel = page.getByRole('img', { name: /^Drawing: your parcel, closed and stamped Cash on delivery/ });
  await expect(parcel).toContainText('E2E shopperHouse 12, Street 4Gulberg III, Lahore');
  await expect(page.getByRole('region', { name: 'Your books' }).getByRole('listitem')).toContainText(
    /Atomic Habits.*Rs 2,190/,
  );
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
  await expect(page.getByText('E2E, Gulberg III, Lahore', { exact: true })).toBeVisible();
  // Its date card: stamped as far as it has got, with what comes next and what is left to pay.
  const card = page.getByRole('region', { name: `Order RP-${number}` });
  await expect(card.getByRole('list', { name: 'Where your order is' }).getByRole('listitem')).toHaveText([
    /^Order placed \(done\)\d{2} [A-Z][a-z]{2,3} \d{1,2}:\d{2} [ap]m$/,
    /^Confirmed with you \(next\)NextWe’ll call or WhatsApp you to confirm before we ship$/,
    /^With the courier \(to come\)$/,
    /^Delivered \(to come\)You pay the rider when it arrives$/,
  ]);
  await expect(card).toContainText(/To pay the rider Rs [\d,]+/);
  await expect(page.getByRole('region', { name: 'Your book' }).getByRole('listitem')).toHaveText(
    'Atomic HabitsPaperback, English, 2 copies',
  );
  await expect(page.getByRole('link', { name: /^Ask about this order on WhatsApp/ })).toHaveAttribute(
    'href',
    `https://wa.me/923001234567?text=${encodeURIComponent(`Hi Readers Planet, I have a question about order RP-${number}: `)}`,
  );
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

  test('Remove and Save for later take a book out of the cart, and Undo puts it back where it was', async ({
    page,
  }) => {
    const errors = watchForErrors(page);
    for (const slug of ['atomic-habits', 'home-fire']) {
      await page.goto(`/books/${slug}`);
      await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Added to your cart' })).toBeVisible();
    }
    await page.goto('/cart');
    const lines = page.getByRole('list', { name: /Books in your cart/ }).getByRole('listitem');
    await expect(lines).toHaveCount(2);

    await page.getByRole('button', { name: 'Remove Atomic Habits' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Removed Atomic Habits' })).toBeVisible();
    await expect(lines).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(lines).toHaveCount(2);
    await expect(lines.first()).toContainText('Atomic Habits');
    // From the keyboard, focus goes to Undo (the button pressed went with the book).
    await page.getByRole('button', { name: 'Remove Atomic Habits' }).press('Enter');
    await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(lines).toHaveCount(2);
    // And back from Undo to the book's own Remove (Undo went with the toast).
    await expect(page.getByRole('button', { name: 'Remove Atomic Habits' })).toBeFocused();

    // Save for later: onto this browser's wishlist, out of the cart; Undo reverses both.
    await page.getByRole('button', { name: 'Save for later Home Fire' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved Home Fire for later' })).toBeVisible();
    await expect(lines).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(lines).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    await page.goto('/wishlist');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your wishlist is empty');

    await page.goto('/cart');
    await page.getByRole('button', { name: 'Save for later Home Fire' }).click();
    await expect(lines).toHaveCount(1);
    await page.goto('/wishlist');
    await expect(page.getByRole('list', { name: 'Books on your wishlist' })).toContainText('Home Fire');

    // Under the cart: Saved for later, and Move to cart puts it back (and takes it off the wishlist).
    await page.goto('/cart');
    const saved = page.getByRole('region', { name: /^Saved for later/ });
    await expect(saved).toContainText('Home Fire');
    await saved.getByRole('button', { name: 'Move to cart Home Fire' }).click();
    await expect(lines).toHaveCount(2);
    await expect(saved).toHaveCount(0);
    await page.goto('/wishlist');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your wishlist is empty');

    // An empty cart still shows what was saved for later, with the way back.
    await page.goto('/cart');
    await page.getByRole('button', { name: 'Remove Atomic Habits' }).click();
    await page.getByRole('button', { name: 'Save for later Home Fire' }).click();
    await expect(page.getByText('Your cart is empty')).toBeVisible();
    await saved.getByRole('button', { name: 'Move to cart Home Fire' }).click();
    await expect(lines).toHaveCount(1);
    expect(errors).toEqual([]);
  });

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
    // On phones the button is in the bar at the foot of the screen, and only there.
    const placeOrder = page.getByRole('button', { name: 'Place order', exact: true });
    await expect(placeOrder).toHaveCount(1);
    await expect(placeOrder).toBeDisabled();
    // The reason sits in the bar at the foot of the screen, next to the button.
    await expect(placeOrder.locator('..')).toContainText('Some books in your cart can’t be ordered as they are.');

    // Fixed in the cart: Place order works again.
    await page.goto('/cart');
    await page.getByRole('button', { name: /^Change to \d+$/ }).click();
    await page.goto('/checkout');
    await expect(placeOrder).toBeEnabled();
  });
});
