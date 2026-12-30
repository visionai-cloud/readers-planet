import type { Page } from '@playwright/test';
import { watchForErrors } from './errors';
import { expect, test } from './fixtures';

// The pages with nothing on them: what they say, and the ways on.

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const search = (page: Page) => page.getByRole('combobox', { name: 'Search books' });

test('an empty wishlist takes its first book from the shelf under it, and is empty again without it', async ({
  page,
}) => {
  const errors = watchForErrors(page);
  await page.goto('/wishlist');
  await expect(heading(page)).toHaveText('Your wishlist is empty');
  await expect(page.getByRole('img', { name: 'Drawing: an open book whose pages curl into a heart' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse books' })).toHaveAttribute('href', '/books');
  // Someone with an account finds the way to theirs.
  await expect(page.getByRole('main').getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute(
    'href',
    /^\/sign-in\?/,
  );

  const shelf = page.getByRole('region', { name: 'New releases' });
  const heart = shelf.getByRole('button', { name: /^Save .+ to wishlist$/ }).first();
  const title = (await heart.getAttribute('aria-label'))!.replace(/^Save (.+) to wishlist$/, '$1');
  await heart.click();
  await expect(heading(page)).toHaveText('Wishlist (1)');
  const list = page.getByRole('list', { name: 'Books on your wishlist' });
  await expect(list.getByRole('article')).toHaveCount(1);
  await expect(list).toContainText(title);

  await list.getByRole('button', { name: `Save ${title} to wishlist` }).click();
  await expect(heading(page)).toHaveText('Your wishlist is empty');
  expect(errors).toEqual([]);
});

test('two hearts pressed quickly under an empty wishlist both stay on it', async ({ page }) => {
  await page.goto('/wishlist');
  const hearts = page
    .getByRole('region', { name: 'New releases' })
    .getByRole('button', { name: /^Save .+ to wishlist$/ });
  await expect(hearts.first()).toBeEnabled();
  // The page's answer to the first is slow, so the second is pressed before it comes.
  await page.route(/\/wishlist\?.*_rsc=/, async (r) => {
    await new Promise((done) => setTimeout(done, 600));
    await r.continue();
  });
  await hearts.nth(0).click();
  await hearts.nth(1).click();
  await expect(heading(page)).toHaveText('Wishlist (2)');
  await expect(page.getByRole('list', { name: 'Books on your wishlist' }).getByRole('article')).toHaveCount(2);
  await page.reload();
  await expect(heading(page)).toHaveText('Wishlist (2)');
});

test('a search that finds nothing keeps the words in the page’s only search box, to change them', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/search?q=zzzzqqqq');
  await expect(heading(page)).toHaveText('No books match “zzzzqqqq”');
  await expect(page.getByRole('img', { name: /^Drawing: a magnifying glass/ })).toBeVisible();
  await expect(search(page)).toHaveCount(1);
  await expect(search(page)).toHaveValue('zzzzqqqq');
  await search(page).fill('atomic habits');
  await search(page).press('Enter');
  await expect(heading(page)).toHaveText('Results for “atomic habits”');
  // The header's box is back, with the new words.
  await expect(search(page)).toHaveCount(1);
  await expect(search(page)).toHaveValue('atomic habits');
  expect(errors).toEqual([]);
});

test('a missing page leads to the shelves, and to asking for a book', async ({ page }) => {
  const res = await page.goto('/books/no-such-book');
  expect(res?.status()).toBe(404);
  await expect(heading(page)).toHaveText('This page isn’t on our shelves');
  await expect(page.getByRole('img', { name: /^Drawing: someone on a ladder/ })).toBeVisible();
  await expect(search(page)).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('link', { name: 'request a book' })).toHaveAttribute(
    'href',
    '/request-a-book',
  );
  await page.getByRole('navigation', { name: 'Shelves' }).getByRole('link', { name: 'All categories' }).click();
  await expect(page).toHaveURL('/categories');
});

test('an address with no page is drawn by the server: it works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const res = await page.goto('/no-such-page/at-all');
  expect(res?.status()).toBe(404);
  await expect(page).toHaveTitle(/^Page not found/);
  await expect(heading(page)).toHaveText('This page isn’t on our shelves');
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await search(page).fill('atomic');
  await search(page).press('Enter');
  await expect(page).toHaveURL('/search?q=atomic');
  await context.close();
});

test('without motion the drawings are still from the start', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/no-such-page');
  const drawing = page.getByRole('img', { name: /^Drawing: someone on a ladder/ });
  await expect(drawing).toBeVisible();
  const moving = () =>
    drawing.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
  await expect.poll(moving, { timeout: 500 }).toBe(0);
});
