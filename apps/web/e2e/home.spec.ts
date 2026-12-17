import { expect, test } from '@playwright/test';
import { watchForErrors } from './errors';

test('home page shows the shelves from the catalog, without errors, out of search engines', async ({ page }) => {
  const errors = watchForErrors(page);
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Books delivered across Pakistan. Pay when they arrive.',
  );
  for (const shelf of ['New releases', 'Bestsellers', 'Urdu literature']) {
    await expect(page.getByRole('heading', { level: 2, name: shelf })).toBeVisible();
  }
  // The sample catalog has no pre-orders, so the Coming soon shelf is left out rather than shown empty.
  await expect(page.getByRole('heading', { level: 2, name: 'Coming soon' })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  expect(errors).toEqual([]);
});

test('the home page fits the phone’s width: the shelves scroll, the page doesn’t', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'New releases' })).toBeVisible();
  // A wider page makes phones zoom out and lets the whole page slide sideways. Text for screen readers inside a
  // shelf (a sale price's "was") once escaped the shelf and widened it.
  const { pageWidth, screenWidth } = await page.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    screenWidth: document.documentElement.clientWidth,
  }));
  expect(pageWidth).toBe(screenWidth);
  expect(await page.evaluate(() => window.innerWidth)).toBe(page.viewportSize()!.width);
});

test('a book card shows its sale price, discount, edition and stock', async ({ page }) => {
  await page.goto('/');
  const card = page
    .getByRole('region', { name: 'New releases' })
    .getByRole('article')
    .filter({ has: page.getByRole('link', { name: 'Atomic Habits', exact: true }) });
  await card.scrollIntoViewIfNeeded();
  // Sample data: Rs 1,460 on sale at Rs 1,095.
  await expect(card).toContainText('Rs 1,095');
  await expect(card.locator('s')).toHaveText('was Rs 1,460');
  await expect(card).toContainText('−25%');
  await expect(card).toContainText('Paperback, English');
  await expect(card).toContainText('In stock');
  await expect(card.getByRole('link', { name: 'James Clear' })).toHaveAttribute('href', '/authors/james-clear');
  await expect(card.getByRole('link', { name: 'Atomic Habits', exact: true })).toHaveAttribute(
    'href',
    '/books/atomic-habits',
  );
});

test('the Urdu shelf shows Urdu titles in Urdu script', async ({ page }) => {
  await page.goto('/');
  const shelf = page.getByRole('region', { name: 'Urdu literature' });
  await expect(shelf.getByRole('link', { name: 'Peer-e-Kamil' })).toBeVisible();
  await expect(shelf.locator('[lang="ur"]').first()).toBeAttached();
  await expect(shelf.getByRole('link', { name: 'View all Urdu literature', exact: true })).toHaveAttribute(
    'href',
    '/books?language=ur',
  );
});

test('the category menu opens a category, then lists its subcategories', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones get the menu button; desktop has the category row and its Browse button');
  await page.goto('/');
  await page.getByRole('button', { name: 'Menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Browse' });
  await menu.getByRole('button', { name: /^Fiction/ }).click();

  const back = menu.getByRole('button', { name: 'All categories' });
  await expect(back).toBeFocused();
  await expect(menu.getByRole('link', { name: /^All fiction/ })).toHaveAttribute('href', '/categories/fiction');
  await expect(menu.getByRole('link', { name: /^Pakistani writing in English/ })).toHaveAttribute(
    'href',
    '/categories/fiction/pakistani-writing-in-english',
  );

  await back.click();
  await expect(menu.getByRole('button', { name: /^Fiction/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('choosing a subcategory closes the menu, and it reopens at the top level', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones get the menu button');
  await page.goto('/');
  const menu = page.getByRole('dialog', { name: 'Browse' });

  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: /^Fiction/ }).click();
  await menu.getByRole('link', { name: /^Pakistani writing in English/ }).click();
  // A client-side navigation: the header, and the menu's state, stay mounted.
  await expect(page).toHaveURL('/categories/fiction/pakistani-writing-in-english');
  await expect(menu).toBeHidden();

  await page.getByRole('button', { name: 'Menu' }).click();
  // The subcategory panel is inert again: the menu starts from the list of categories.
  const back = menu.getByRole('button', { name: 'All categories', includeHidden: true });
  await expect(back.locator('xpath=ancestor::*[@inert]')).toHaveCount(1);
  await expect(
    menu.locator('xpath=.//button[starts-with(normalize-space(), "Fiction")]/ancestor::*[@inert]'),
  ).toHaveCount(0);
});

test('desktop shows the top categories in the header', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop only');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Categories' });
  await expect(nav.getByRole('link', { name: 'Urdu books' })).toHaveAttribute('href', '/categories/urdu-books');
  await expect(nav.getByRole('button', { name: 'Browse categories' })).toBeVisible();
});

test('search sends the words to the search page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Search books' }).fill('atomic habits');
  await page.getByRole('combobox', { name: 'Search books' }).press('Enter');
  await expect(page).toHaveURL('/search?q=atomic+habits');
});

test('WhatsApp opens a chat with the configured number', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Chat on WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/923001234567\?text=Hi%20Readers%20Planet/,
  );
});

test('unknown pages return a real 404 with a way home', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL('/');
});
