import { expect, test, type Page } from '@playwright/test';

/**
 * Pages linked from the home page that the next PRs of Phase 2 add (listings, categories, books, authors, search).
 * Until then Next's link prefetching gets a 404 for them. Remove each pattern when its page lands.
 */
const PENDING_ROUTES = [/^\/books(\/|$)/, /^\/categories\//, /^\/authors\//, /^\/search$/];

/** Collects page errors and failed requests, except prefetches of the pending routes above. */
function watchForErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() < 400) return;
    const path = new URL(r.url()).pathname;
    if (!PENDING_ROUTES.some((p) => p.test(path))) errors.push(`${r.status()} ${r.url()}`);
  });
  page.on('console', (m) => {
    // Failed requests are reported (and filtered) above.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  return errors;
}

test('home page shows the shelves from the catalog, without errors, out of search engines', async ({ page }) => {
  const errors = watchForErrors(page);
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Books delivered across Pakistan. Pay when they arrive.',
  );
  for (const shelf of ['New releases', 'Bestsellers', 'Urdu books']) {
    await expect(page.getByRole('heading', { level: 2, name: shelf })).toBeVisible();
  }
  // The sample catalog has no pre-orders, so the Coming soon shelf is left out rather than shown empty.
  await expect(page.getByRole('heading', { level: 2, name: 'Coming soon' })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  expect(errors).toEqual([]);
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
  const shelf = page.getByRole('region', { name: 'Urdu books' });
  await expect(shelf.getByRole('link', { name: 'Peer-e-Kamil' })).toBeVisible();
  await expect(shelf.locator('[lang="ur"]').first()).toBeAttached();
  await expect(shelf.getByRole('link', { name: 'View all Urdu books', exact: true })).toHaveAttribute(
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
  await expect(menu.getByRole('link', { name: /^All Fiction/ })).toHaveAttribute('href', '/categories/fiction');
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
  // Cancel link navigations (the category pages arrive in the next PR), so the menu keeps its state as it does after
  // a client-side navigation; the menu's own click handler still runs.
  await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault(), { capture: true }));
  const menu = page.getByRole('dialog', { name: 'Browse' });

  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: /^Fiction/ }).click();
  await menu.getByRole('link', { name: /^Pakistani writing in English/ }).click();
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
  await page.getByRole('searchbox', { name: 'Search books' }).fill('atomic habits');
  await page.getByRole('searchbox', { name: 'Search books' }).press('Enter');
  await expect(page).toHaveURL('/search?q=atomic+habits');
});

test('WhatsApp opens a chat with the configured number', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Chat with us on WhatsApp' })).toHaveAttribute(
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
