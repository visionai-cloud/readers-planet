import { expect, test } from './fixtures';
import { watchForErrors } from './errors';

// Quick view (design: QuickView.dc.html): desktop, from a card's cover.
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'Desktop and tablet widths: phones open the book’s page');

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

test('quick view fetches a book once, however often it is opened', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (r) => r.url().includes('/api/v1/works/atomic-habits') && fetched.push(r.url()));
  await page.goto('/categories/non-fiction');
  const open = page.getByRole('button', { name: 'Quick view of Atomic Habits' });
  const dialog = page.getByRole('dialog', { name: 'Atomic Habits' });
  for (let i = 0; i < 2; i++) {
    await open.focus();
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('button', { name: 'Add to cart' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  expect(fetched).toHaveLength(1);
});

test.describe('on a touch tablet', () => {
  test.use({ viewport: { width: 1366, height: 1024 }, isMobile: true, hasTouch: true });

  test('there is no quick view button to tap by mistake: the cover opens the book', async ({ page }) => {
    await page.goto('/categories/non-fiction');
    await expect(page.getByRole('button', { name: 'Quick view of Atomic Habits' })).toBeHidden();
  });
});
