import { expect, test } from './fixtures';
import { watchForErrors } from './errors';

// Quick view (design: QuickView.dc.html): desktop, from a card's cover.
test.skip(({ isMobile }) => isMobile, 'Desktop only: phones open the book’s page');

test('quick view shows a book’s editions and adds the chosen one to the cart', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/categories/non-fiction');
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Atomic Habits', exact: true }) });
  await card.hover();
  await card.getByRole('button', { name: 'Quick view of Atomic Habits' }).click();

  const dialog = page.getByRole('dialog', { name: 'Atomic Habits' });
  await expect(dialog.getByText('by James Clear')).toBeVisible();
  const editions = dialog.getByRole('group', { name: 'Edition' });
  await expect(editions.getByRole('button', { pressed: true })).toHaveText(/^Paperback, English · Rs/);
  // Another edition: its own price, stock and button.
  await editions.getByRole('button', { name: /^Hardcover/ }).click();
  await expect(editions.getByRole('button', { name: /^Hardcover/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByText(/^On order/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Order now' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: /^See full details/ })).toHaveAttribute(
    'href',
    /^\/books\/atomic-habits\?edition=/,
  );

  // Back to the paperback in stock, into the cart.
  await editions.getByRole('button', { name: 'Paperback, English · Rs 1,095' }).click();
  await expect(dialog.getByText('In stock')).toBeVisible();
  await dialog.getByRole('button', { name: 'Add to cart' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Atomic Habits added')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cart, 1 book' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('quick view closes with Escape, back on the button that opened it', async ({ page }) => {
  await page.goto('/categories/non-fiction');
  const open = page.getByRole('button', { name: 'Quick view of Atomic Habits' });
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Atomic Habits' });
  await expect(dialog.getByRole('button', { name: 'Add to cart' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});
