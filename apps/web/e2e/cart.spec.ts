import type { Page } from '@playwright/test';
import { watchForErrors } from './errors';
import { expect, test } from './fixtures';

// The cart's trolley and the checkout's parcel follow what the shopper does. Nothing is ordered here
// (checkout.spec.ts does that).

const trolley = (page: Page) => page.getByRole('img', { name: /^Drawing: .*trolley/ });
const parcel = (page: Page) => page.getByRole('img', { name: /^Drawing: .*parcel/ });

async function addToCart(page: Page, ...slugs: string[]) {
  for (const slug of slugs) {
    await page.goto(`/books/${slug}`);
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Added to your cart' })).toBeVisible();
  }
}

test('the books in the cart stand on the trolley, and come off it with the last one', async ({ page }) => {
  const errors = watchForErrors(page);
  await addToCart(page, 'atomic-habits', 'peer-e-kamil');
  await page.goto('/cart');
  await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toHaveCount(1);
  await expect(trolley(page)).toHaveAccessibleName('Drawing: a wooden library trolley carrying your 2 books');
  // An Urdu book has its own title beside the English one.
  await expect(page.getByRole('listitem').filter({ hasText: 'Peer-e-Kamil' }).first()).toContainText('پیرِ کامل');

  await page.getByRole('button', { name: 'One more Peer-e-Kamil' }).click();
  await expect(trolley(page)).toHaveAccessibleName('Drawing: a wooden library trolley carrying your 3 books');
  await page.getByRole('button', { name: 'Remove Peer-e-Kamil' }).click();
  await expect(trolley(page)).toHaveAccessibleName('Drawing: a wooden library trolley carrying your 1 book');
  await page.getByRole('button', { name: 'Remove Atomic Habits' }).click();
  await expect(trolley(page)).toHaveAccessibleName('Drawing: an empty wooden library trolley');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your cart is empty');
  await expect(page.getByRole('link', { name: 'Browse books' })).toHaveAttribute('href', '/books');
  await expect(page.getByRole('heading', { level: 2, name: 'You might also like' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'See bestsellers' })).toHaveAttribute('href', /sort=bestselling/);
  expect(errors).toEqual([]);
});

test('the parcel’s label is written as the address is typed, and each step is ticked when it is filled in', async ({
  page,
}) => {
  const errors = watchForErrors(page);
  await addToCart(page, 'atomic-habits');
  await page.goto('/checkout');
  const step = (name: string) => page.getByRole('heading', { level: 2, name });
  // Blank, the label says what goes where.
  await expect(parcel(page)).toContainText('House and street');

  await page.getByLabel('Mobile number').fill('0300 1234567');
  await expect(step('Your details')).not.toHaveAccessibleName(/filled in/);
  await page.getByLabel('Full name').fill('Ayesha Khan');
  await expect(step('Your details')).toHaveAccessibleName(/filled in/);
  await expect(step('Payment')).not.toHaveAccessibleName(/filled in/);

  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  await expect(parcel(page)).toContainText('Ayesha KhanHouse 12, Street 4Gulberg III, Lahore0300 1234567');
  await expect(step('Delivery address')).toHaveAccessibleName(/filled in/);
  await expect(step('Payment')).toHaveAccessibleName(/filled in/);

  // The summary shows the book, and leads back to the cart.
  const summary = page.getByRole('complementary', { name: 'Order summary' });
  await expect(summary.getByRole('listitem')).toContainText('Atomic Habits');
  await expect(summary.getByRole('link', { name: 'Edit cart' })).toHaveAttribute('href', '/cart');
  expect(errors).toEqual([]);
});

test('an order the shop can’t take says why beside Place order, and keeps what was typed', async ({ page }) => {
  await addToCart(page, 'atomic-habits');
  await page.route('**/api/v1/orders', (r) =>
    r.fulfill({ status: 409, json: { error: { code: 'TOO_MANY_ORDERS', message: 'Sample reason from the shop.' } } }),
  );
  await page.goto('/checkout');
  await page.getByLabel('Mobile number').fill('0300 1234567');
  await page.getByLabel('Full name').fill('Ayesha Khan');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 12, Street 4');
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  // On phones in the bar at the foot of the screen too, where the button is.
  await expect(page.getByText('Sample reason from the shop.').filter({ visible: true }).first()).toBeInViewport();
  await expect(page.getByRole('button', { name: /^Place order · Rs/ })).toBeEnabled();
  await expect(page.getByLabel('Area')).toHaveValue('Gulberg III');
});
