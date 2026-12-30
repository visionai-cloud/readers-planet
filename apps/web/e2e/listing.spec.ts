import { devices, expect, test, type Locator, type Page } from '@playwright/test';
import { watchForErrors } from './errors';

// Against the sample catalog: 6 visible books, 3 of them in Urdu, 1 in Fiction; the cheapest is Rs 850.

/** Opens a filter that starts folded. */
const unfold = (filters: Locator, name: string) => filters.locator('summary').filter({ hasText: name }).click();
const results = (page: Page) => page.getByRole('region', { name: 'Books' }).getByRole('article');

test('All books lists the catalog with its breadcrumb, without errors', async ({ page }) => {
  const errors = watchForErrors(page);
  const res = await page.goto('/books');
  expect(res?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All books');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Home' })).toBeVisible();
  await expect(results(page)).toHaveCount(6);

  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
  expect(ld).toMatchObject({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { position: 1, name: 'Home', item: 'http://localhost:3000/' },
      { position: 2, name: 'All books', item: 'http://localhost:3000/books' },
    ],
  });
  expect(errors).toEqual([]);
});

test('a category page shows its trail, its shelves and only its books', async ({ page }) => {
  await page.goto('/categories/fiction');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fiction');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Fiction');
  await expect(results(page)).toHaveCount(1);
  await expect(
    page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: /Pakistani writing in English/ }),
  ).toHaveAttribute('href', '/categories/fiction/pakistani-writing-in-english');
});

test('unknown categories, malformed paths and pages past the end are real 404s', async ({ page }) => {
  for (const path of ['/categories/no-such-category', '/categories/Not_A_Path', '/books?page=9']) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page isn’t on our shelves');
  }
});

test('desktop: ticking a filter narrows the results at once, and its chip removes it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books');
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  await sidebar.getByRole('checkbox', { name: /^Urdu \d/ }).check();

  await expect(page).toHaveURL('/books?language=ur');
  await expect(results(page)).toHaveCount(3);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All books');

  await page.getByRole('list', { name: 'Filters applied' }).getByRole('link', { name: /^Urdu/ }).last().click();
  await expect(page).toHaveURL('/books');
  await expect(results(page)).toHaveCount(6);
  await expect(sidebar.getByRole('checkbox', { name: /^Urdu \d/ })).not.toBeChecked();

  // Ticked again after its chip took it off: it applies again (the form reset the box behind React's back).
  await sidebar.getByRole('checkbox', { name: /^Urdu \d/ }).check();
  await expect(page).toHaveURL('/books?language=ur');
  await expect(results(page)).toHaveCount(3);
});

test('desktop: On sale and the price shortcuts narrow the list, and show when they are set', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books');
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  await unfold(sidebar, 'Offers');
  await sidebar.getByRole('checkbox', { name: /^On sale \d/ }).check();
  await expect(page).toHaveURL('/books?sale=true');
  await expect(results(page).first()).toContainText('%');

  await sidebar.getByRole('link', { name: 'Rs 1,000–2,000' }).click();
  await expect(page).toHaveURL('/books?priceMin=1000&priceMax=2000&sale=true');
  await expect(sidebar.getByRole('link', { name: 'Rs 1,000–2,000' })).toHaveAttribute('aria-current', 'true');
  await expect(sidebar.getByRole('checkbox', { name: /^On sale \d/ })).toBeChecked();
});

test('desktop: the Author filter narrows the list to their books, and its chip names them', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books');
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  await unfold(sidebar, 'Author');
  await sidebar.getByRole('checkbox', { name: /^James Clear \d/ }).check();
  await expect(page).toHaveURL('/books?authors=james-clear');
  const books = results(page);
  await expect(books.first()).toBeVisible();
  for (const book of await books.all()) await expect(book).toContainText('James Clear');
  await expect(
    page
      .getByRole('list', { name: 'Filters applied' })
      .getByRole('link', { name: /^James Clear/ })
      .last(),
  ).toBeVisible();
});

test('phone: the filter sheet updates its count as boxes are ticked, and its button shows the books', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The filter sheet is for phones');
  await page.goto('/books');
  await page.getByRole('button', { name: /^Filter/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Filter' });
  await sheet.getByRole('checkbox', { name: /^Urdu \d/ }).check();

  await expect(page).toHaveURL('/books?language=ur');
  await expect(sheet.getByRole('button', { name: 'Show 3 books' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Show 3 books' }).click();
  await expect(sheet).toBeHidden();
  await expect(results(page)).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^Filter 1 applied/ })).toBeVisible();
});

test('sorting by price puts the cheapest book first', async ({ page, isMobile }) => {
  await page.goto('/books');
  await page.locator(isMobile ? '#sort-phone' : '#sort-desktop').selectOption('price_asc');
  await expect(page).toHaveURL('/books?sort=price_asc');
  await expect(results(page).first()).toContainText('Rs 850');
});

test('filters work without JavaScript, as a plain form', async ({ browser, isMobile }) => {
  test.skip(isMobile, 'Without JavaScript the phone sheet cannot open; the desktop sidebar is the fallback');
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/books');
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  await sidebar.getByRole('checkbox', { name: /^Urdu \d/ }).check();
  await sidebar.getByLabel('Highest price in rupees').fill('1150');
  await sidebar.getByRole('button', { name: 'Apply' }).click();

  await expect(page).toHaveURL(/\/books\?.*language=ur/);
  // Urdu books up to Rs 1,150: Rs 850 and Rs 1,100.
  await expect(results(page)).toHaveCount(2);
  await context.close();
});

test('filtered and re-sorted listings stay out of search results and point at the plain listing', async ({ page }) => {
  await page.goto('/books?language=ur&sort=price_asc');
  // Before launch (ALLOW_INDEXING unset) the whole site is nofollow too, and a variant must not loosen that.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'http://localhost:3000/books');
});

test('ticking a filter with the keyboard keeps focus on that box', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books');
  const urdu = page.getByRole('complementary', { name: 'Filters' }).getByRole('checkbox', { name: /^Urdu \d/ });
  await urdu.focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL('/books?language=ur');
  await expect(results(page)).toHaveCount(3);
  await expect(urdu).toBeFocused();
  await expect(urdu).toBeChecked();
});

test('the results show they are updating while a filter loads', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books');
  // Hold the next page's data back, as a slow network would.
  let release = () => {};
  await page.route(/\/books\?.*language=ur/, async (route) => {
    await new Promise<void>((resolve) => (release = resolve));
    await route.continue();
  });
  await page
    .getByRole('complementary', { name: 'Filters' })
    .getByRole('checkbox', { name: /^Urdu \d/ })
    .check();
  const busy = page.locator('[aria-busy="true"]').filter({ has: page.getByRole('article').first() });
  await expect(busy).toHaveCount(1);
  release();
  await expect(results(page)).toHaveCount(3);
  await expect(busy).toHaveCount(0);
});

test('picking Newest gives the plain listing URL, not a second address for it', async ({ page, isMobile }) => {
  await page.goto('/books?sort=price_asc');
  await page.locator(isMobile ? '#sort-phone' : '#sort-desktop').selectOption('newest');
  await expect(page).toHaveURL('/books');
});

test('a price that is not a number is stopped with a message, not silently ignored', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books');
  const sidebar = page.getByRole('complementary', { name: 'Filters' });
  const from = sidebar.getByLabel('Lowest price in rupees');
  await from.fill('1 500');
  await sidebar.getByRole('button', { name: 'Apply' }).click();
  await expect(from).toHaveJSProperty('validity.patternMismatch', true);
  await expect(page).toHaveURL('/books');
});

test('phones can filter without JavaScript', async ({ browser, isMobile }) => {
  test.skip(!isMobile, 'Phones only: desktop has the sidebar');
  const context = await browser.newContext({ ...devices['Pixel 7'], javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/books');
  await expect(page.getByRole('button', { name: /^Filter/ })).toBeHidden();
  const form = page
    .locator('form')
    .filter({ has: page.getByLabel('Highest price in rupees') })
    .first();
  await form.getByRole('checkbox', { name: /^Urdu \d/ }).check();
  await form.getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/\/books\?.*language=ur/);
  await expect(results(page)).toHaveCount(3);
  await context.close();
});

test('All categories finds a category by name and goes to it', async ({ page }) => {
  await page.goto('/categories');
  await page.getByLabel('Find a category').fill('nov');
  const found = page.getByRole('list', { name: 'Categories found' }).getByRole('link', { name: /^Novels/ });
  await expect(found).toContainText('Urdu books');
  await found.click();
  await expect(page).toHaveURL('/categories/urdu-books/novels');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Novels');
});

test('desktop: a long filter starts folded, and stays open when its last choice is taken off', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The sidebar is desktop only');
  await page.goto('/books?authors=james-clear');
  const box = page.getByRole('complementary', { name: 'Filters' }).getByRole('checkbox', { name: /^James Clear \d/ });
  // Open here, since it is in use; folded on the plain list.
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(page).toHaveURL('/books');
  await expect(results(page)).toHaveCount(6);
  await expect(box).toBeVisible();
  await page.reload();
  await expect(results(page)).toHaveCount(6);
  await expect(box).toBeHidden();
});

test('a choice made before the page’s script has loaded is kept, and applied once it has', async ({
  page,
  isMobile,
}) => {
  // Hold the scripts back, as a slow phone would.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/books', { waitUntil: 'commit' });
  await page.locator(isMobile ? '#sort-phone' : '#sort-desktop').selectOption('price_asc');
  await expect(page).toHaveURL('/books');
  release();
  await expect(page).toHaveURL('/books?sort=price_asc');
  await expect(results(page).first()).toContainText('Rs 850');
});
