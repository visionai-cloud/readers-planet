import { expect, test, type Page } from '@playwright/test';
import { watchForErrors } from './errors';

const results = (page: Page) => page.getByRole('region', { name: 'Books' }).getByRole('article');

test('search finds a book through a typo, most relevant first, and stays out of search engines', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/search?q=atomc+habits');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Results for “atomc habits”');
  await expect(results(page).first()).toContainText('Atomic Habits');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByRole('combobox', { name: 'Search books' })).toHaveValue('atomc habits');
  expect(errors).toEqual([]);
});

test('the authors found stand in the drawer as cards, most books first, and lead to their own pages', async ({
  page,
}) => {
  await page.goto('/search?q=atomic');
  const cards = page.getByRole('navigation', { name: 'Authors found' }).getByRole('link');
  await expect(cards).toHaveText(['James Clear 2 found']);
  await cards.first().click();
  await expect(page).toHaveURL('/authors/james-clear');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('James Clear');
});

test('search finds Urdu titles typed in Urdu', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('پیر کامل'));
  await expect(results(page).first()).toContainText('Peer-e-Kamil');
});

test('a search with no results says what to try, and offers to request the book with its title filled in', async ({
  page,
}) => {
  await page.goto('/search?q=zzzzqqqq');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No books match “zzzzqqqq”');
  await page.getByRole('link', { name: 'Request this book' }).click();
  await expect(page).toHaveURL('/request-a-book?title=zzzzqqqq');
  await expect(page.getByLabel(/Book title/)).toHaveValue('zzzzqqqq');
});

test('a search with no exact match shows the closest matches from a shorter search', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('atomic zzzzqqqq'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No exact matches for “atomic zzzzqqqq”');
  const closest = page.getByRole('region', { name: /^Results for “atomic”/ });
  await expect(closest.getByRole('article').first()).toContainText('Atomic Habits');
  await expect(closest.getByRole('link', { name: /^See all/ })).toHaveAttribute('href', '/search?q=atomic');
});

test('an address the store has no page for is a real 404, with the store around it and a way on', async ({ page }) => {
  const res = await page.goto('/no-such-page/at-all');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page isn’t on our shelves');
  await expect(page.getByRole('contentinfo')).toBeVisible();
  // One search box: the page's own, in place of the header's.
  await page.getByRole('combobox', { name: 'Search books' }).fill('atomic');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL('/search?q=atomic');
});

test('filters on a search keep the search', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/search?q=atomic');
  await page
    .getByRole('complementary', { name: 'Filters' })
    .getByRole('checkbox', { name: /^Urdu \d/ })
    .check();
  await expect(page).toHaveURL('/search?q=atomic&language=ur');
  await expect(results(page)).toHaveCount(1);
});

test('suggestions appear while typing; arrow keys and Enter open a book', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'Search books' });
  await box.fill('atom');
  const list = page.getByRole('listbox', { name: 'Suggestions' });
  await expect(list.getByRole('option', { name: /^Atomic Habits James Clear/ })).toBeVisible();
  await expect(box).toHaveAttribute('aria-expanded', 'true');

  await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', 'suggest-book-atomic-habits');
  await box.press('Enter');
  await expect(page).toHaveURL('/books/atomic-habits');
});

test('Escape closes the suggestions, and Enter then searches for what was typed', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'Search books' });
  await box.fill('atom');
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
  await box.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeHidden();
  await box.press('Enter');
  await expect(page).toHaveURL('/search?q=atom');
});

test('search works without JavaScript, as a plain form', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Search books' }).fill('atomic');
  await page.getByRole('combobox', { name: 'Search books' }).press('Enter');
  await expect(page).toHaveURL('/search?q=atomic');
  await expect(page.getByRole('region', { name: 'Books' }).getByRole('article').first()).toContainText('Atomic');
  await context.close();
});

test('a different search hides the old suggestions, so Enter cannot open one of them', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'Search books' });
  await box.fill('atom');
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
  await box.fill('zz');
  await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-expanded', 'false');
  await box.press('Enter');
  await expect(page).toHaveURL('/search?q=zz');
});

test('suggestions arriving after the shopper has searched do not reopen over the results', async ({ page }) => {
  await page.goto('/');
  let release = () => {};
  await page.route(/\/api\/v1\/search\/suggest/, async (route) => {
    await new Promise<void>((resolve) => (release = resolve));
    await route.continue().catch(() => {});
  });
  const box = page.getByRole('combobox', { name: 'Search books' });
  await box.fill('atom');
  await page.waitForTimeout(300); // past the debounce: the request is waiting on the network
  await box.press('Enter');
  await expect(page).toHaveURL('/search?q=atom');
  release();
  await page.waitForTimeout(500);
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeHidden();
});

test('a search that is too short once spaces are trimmed is stopped with a message', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'Search books' });
  await box.fill(' a');
  await box.press('Enter');
  await expect(page).toHaveURL('/');
  await expect(box).toHaveJSProperty('validationMessage', 'Type at least 2 letters to search.');
});

test('?q= on a category page is ignored: same books, same canonical link, and filters do not carry it', async ({
  page,
  isMobile,
}) => {
  await page.goto('/categories/fiction?q=atomic');
  await expect(results(page)).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'http://localhost:3000/categories/fiction',
  );
  test.skip(isMobile, 'The sidebar is desktop only');
  await page
    .getByRole('complementary', { name: 'Filters' })
    .getByRole('checkbox', { name: /^English \d/ })
    .check();
  await expect(page).toHaveURL('/categories/fiction?language=en');
});
