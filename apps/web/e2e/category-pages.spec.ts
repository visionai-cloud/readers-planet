import { expect, test, type Page } from '@playwright/test';
import { watchForErrors } from './errors';

// The open book at the top of a category page: its title page, and its Contents, which lead to the shelves inside.
const contents = (page: Page, name = 'Contents') => page.getByRole('navigation', { name });
const title = (page: Page) => page.getByRole('heading', { level: 1 });

test('Contents lead into a shelf, back up, and along to its neighbours', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/categories/urdu-books');
  await expect(title(page)).toHaveText('Urdu books');
  await contents(page)
    .getByRole('link', { name: /^Novels/ })
    .click();
  await expect(page).toHaveURL('/categories/urdu-books/novels');
  await expect(title(page)).toHaveText('Novels');

  // Nothing inside Novels: its neighbours, with this page marked, and the way back up.
  await expect(contents(page).getByRole('link', { name: /^Novels/ })).toHaveAttribute('aria-current', 'page');
  await contents(page)
    .getByRole('link', { name: /^Translations into Urdu/ })
    .click();
  await expect(title(page)).toHaveText('Translations into Urdu');
  await contents(page)
    .getByRole('link', { name: /^All Urdu books/ })
    .click();
  await expect(page).toHaveURL('/categories/urdu-books');
  expect(errors).toEqual([]);
});

test('the title page counts the whole category; the list counts what the filters leave', async ({ page, isMobile }) => {
  await page.goto('/categories/urdu-books?format=HARDCOVER');
  const all = await page.getByRole('heading', { level: 1 }).locator('xpath=following-sibling::p').textContent();
  expect(all).toMatch(/^\d+ books?$/);
  const shown = page
    .getByText(/^\d+ books?$/)
    .and(page.locator('[aria-live]'))
    .filter({ visible: true });
  await expect(shown).toHaveCount(1);
  expect(parseInt((await shown.textContent())!, 10)).toBe(await page.getByRole('article').count());
  expect(parseInt(all!, 10)).toBeGreaterThanOrEqual(parseInt((await shown.textContent())!, 10));
  if (!isMobile) await expect(page.getByRole('heading', { level: 2, name: /^\d+ books?$/ })).toBeVisible();
});

test('All books opens on every department', async ({ page }) => {
  await page.goto('/books');
  await expect(contents(page).getByRole('link', { name: /^Fiction/ })).toHaveAttribute('href', '/categories/fiction');
  await expect(contents(page).getByRole('link', { name: /^Urdu books/ })).toHaveAttribute(
    'href',
    '/categories/urdu-books',
  );
});

test('it all works without script', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/categories/fiction');
  await contents(page)
    .getByRole('link', { name: /^Pakistani writing in English/ })
    .click();
  await expect(title(page)).toHaveText('Pakistani writing in English');
  await expect(page.getByRole('article').first()).toBeVisible();
  await context.close();
});

test('an empty list shows an empty shelf, and the way out', async ({ page }) => {
  await page.goto('/categories/fiction?priceMin=99000');
  const books = page.getByRole('region', { name: 'Books' });
  await expect(books.getByRole('heading', { name: 'No books match these filters' })).toBeVisible();
  await books.getByRole('link', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL('/categories/fiction');
  await expect(books.getByRole('article')).toHaveCount(1);
});

test('a book that isn’t here can be asked for', async ({ page }) => {
  await page.goto('/categories/fiction');
  await page
    .getByRole('region', { name: 'Looking for a book you don’t see here?' })
    .getByRole('link', { name: 'Request a book' })
    .click();
  await expect(page).toHaveURL('/request-a-book');
});

test('every category’s title fits its page, and no page slides sideways', async ({ page, isMobile }) => {
  await page.goto('/categories');
  const paths = await page
    .getByRole('main')
    .getByRole('link')
    .evaluateAll((links) => [
      ...new Set(links.map((a) => a.getAttribute('href')!).filter((h) => h.startsWith('/categories/'))),
    ]);
  expect(paths.length).toBeGreaterThan(5);
  for (const width of isMobile ? [320, 412] : [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of paths) {
      await page.goto(path);
      const fits = await title(page).evaluate((h1) => {
        const box = h1.getBoundingClientRect();
        const words = [...h1.children].map((w) => w.getBoundingClientRect());
        return {
          across: words.every((w) => w.right <= box.right + 1),
          lines: new Set(words.map((w) => Math.round(w.top))).size,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(fits, `${path} at ${width}`).toMatchObject({ across: true, sideways: 0 });
      expect(fits.lines, `${path} at ${width}`).toBeLessThanOrEqual(3);
    }
  }
});

test('phones: a long trail stays on one line, which slides', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones only');
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/categories/non-fiction/self-help/habits-and-productivity');
  const steps = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem');
  await expect(steps).toHaveCount(4);
  const tops = await steps.evaluateAll((items) => items.map((li) => Math.round(li.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await steps.last().scrollIntoViewIfNeeded();
  await expect(steps.last()).toBeInViewport({ ratio: 1 });
});
