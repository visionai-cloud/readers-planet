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

test('search finds Urdu titles typed in Urdu', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('پیر کامل'));
  await expect(results(page).first()).toContainText('Peer-e-Kamil');
});

test('a search with no results says what to try', async ({ page }) => {
  await page.goto('/search?q=zzzzqqqq');
  await expect(page.getByText('No books match “zzzzqqqq”')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse all books' })).toHaveAttribute('href', '/books');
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
