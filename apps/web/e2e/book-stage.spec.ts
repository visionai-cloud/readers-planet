import { expect, test, type Page } from '@playwright/test';
import { watchForErrors } from './errors';

// The book on its page turns when it is dragged or asked to. Opening it, on pages staff added: look-inside.spec.ts.

const stage = (page: Page) => page.getByRole('region', { name: 'The book', exact: true });

test('the book turns to its back and round again', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'See the back' }).click();
  await page.getByRole('button', { name: 'See the front' }).click();
  await expect(page.getByRole('button', { name: 'See the back' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('dragging across the book turns it over; a nudge doesn’t', async ({ page, isMobile }) => {
  test.skip(isMobile, 'With a mouse: phones drag the same way, with a finger');
  await page.goto('/books/atomic-habits');
  const turned = page.getByRole('button', { name: 'See the front' });
  // The button works once the script is there: so does the drag.
  await page.getByRole('button', { name: 'See the back' }).click();
  await turned.click();
  const box = (await stage(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.55];
  const drag = async (by: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + by, y, { steps: 8 });
    // Held still for a moment: a nudge let go of quickly would be a flick.
    await page.waitForTimeout(150);
    await page.mouse.up();
  };
  await drag(30);
  await expect(turned).toHaveCount(0);
  await drag(130);
  await expect(turned).toBeVisible();
});

test('without script the book is a picture, with no buttons that do nothing', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/books/atomic-habits');
  await expect(stage(page).getByText('Atomic Habits').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'See the back' })).toBeHidden();
  await context.close();
});
