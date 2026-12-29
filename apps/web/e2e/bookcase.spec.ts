import { expect, test, type Page } from '@playwright/test';
import { watchForErrors } from './errors';

// The home page's bookcase ("Pick a world"): spines that are links, and the book that comes down from the shelf.
const shelf = (page: Page) => page.getByRole('region', { name: 'Pick a world' });
const spine = (page: Page, name: string | RegExp) => shelf(page).getByRole('listitem').getByRole('link', { name });
const PAKISTANI = 'Pakistani writing in English in Fiction';
const PAKISTANI_URL = '/categories/fiction/pakistani-writing-in-english';
/** The held book's own words, only there while a book is out. */
const tip = (page: Page) => page.getByText('Click the book to open it');

/** Home, scrolled to the shelf, with the held book's script loaded and the spines settled. */
async function toShelf(page: Page) {
  const loaded = page.waitForEvent('requestfinished', (r) => r.url().includes('cover-shelf'));
  await page.goto('/');
  // The shelf is laid out only as it comes near, which can move it: scroll until it stays in view.
  await expect(async () => {
    await spine(page, PAKISTANI).scrollIntoViewIfNeeded();
    await expect(spine(page, PAKISTANI)).toBeInViewport({ ratio: 0.9, timeout: 300 });
  }).toPass();
  await loaded;
  await expect(shelf(page).locator('[data-arrival]')).toHaveCount(0);
}
/** Moves the mouse onto a spine the way a hand does: in steps, not in one jump. */
async function pointAt(page: Page, name: string) {
  const box = (await spine(page, name).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 30);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
}

test('without script every spine is a link to its category', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(shelf(page).getByRole('link', { name: 'View all Pick a world' })).toHaveAttribute('href', '/categories');
  await expect(spine(page, /^Fiction \d+ books?$/)).toHaveAttribute('href', '/categories/fiction');
  await expect(spine(page, PAKISTANI)).toHaveAttribute('href', PAKISTANI_URL);
  await spine(page, PAKISTANI).click();
  await expect(page).toHaveURL(PAKISTANI_URL);
  await context.close();
});

test.describe('with a mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'Phones tap instead');

  test('pointing at a spine takes the book down; Escape and moving away put it back', async ({ page }) => {
    const errors = watchForErrors(page);
    await toShelf(page);
    await pointAt(page, PAKISTANI);
    await expect(tip(page)).toBeVisible();
    await expect(tip(page)).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await expect(tip(page)).toHaveCount(0);

    // Resting where it is doesn't bring it down again; moving does. Then off the shelf altogether.
    await pointAt(page, 'Self-help in Non-fiction');
    await expect(tip(page)).toHaveCSS('opacity', '1');
    await page.mouse.move(4, 200, { steps: 8 });
    await expect(tip(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('clicking opens the book, turns its pages and goes to the category; Back finds the shelf as it was', async ({
    page,
  }) => {
    const errors = watchForErrors(page);
    await toShelf(page);
    await pointAt(page, PAKISTANI);
    await expect(tip(page)).toHaveCSS('opacity', '1');
    // On the book itself, in the middle of the window.
    const { width, height } = page.viewportSize()!;
    await page.mouse.click(width / 2, height / 2);
    await expect(page).toHaveURL(PAKISTANI_URL, { timeout: 8000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Pakistani writing in English' })).toBeVisible();
    // Nothing of the book is left over the new page: the search can be clicked.
    await page.getByRole('combobox', { name: 'Search books' }).click();
    await expect(tip(page)).toHaveCount(0);

    await page.goBack();
    await expect(spine(page, PAKISTANI)).toBeVisible();
    await expect(shelf(page).locator('[data-out]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a second click skips the pages', async ({ page }) => {
    await toShelf(page);
    await spine(page, PAKISTANI).click();
    await expect(page.locator('[data-open]')).toHaveCount(1);
    const { width, height } = page.viewportSize()!;
    await expect(page.locator('[data-here]')).toHaveCount(1);
    const before = Date.now();
    await page.mouse.click(width / 2, height / 2);
    await page.mouse.click(width / 2, height / 2);
    await expect(page).toHaveURL(PAKISTANI_URL);
    // The pages alone take two seconds.
    expect(Date.now() - before).toBeLessThan(1900);
  });

  test('scrolling the page puts the book back', async ({ page }) => {
    await toShelf(page);
    await pointAt(page, PAKISTANI);
    await expect(tip(page)).toHaveCSS('opacity', '1');
    await page.mouse.wheel(0, 120);
    await expect(tip(page)).toHaveCount(0);
  });

  test('a new-tab click is left to the browser', async ({ page, context }) => {
    await toShelf(page);
    const opened = context.waitForEvent('page');
    await spine(page, PAKISTANI).click({ modifiers: ['ControlOrMeta'] });
    await expect(await opened).toHaveURL(PAKISTANI_URL);
    await expect(page).toHaveURL('/');
    await expect(page.locator('[data-open]')).toHaveCount(0);
  });

  test('from the keyboard: arrows go along the shelf, Enter opens the book', async ({ page }) => {
    await toShelf(page);
    const first = shelf(page).getByRole('listitem').getByRole('link').first();
    await first.focus();
    await page.keyboard.press('ArrowRight');
    const second = shelf(page).getByRole('listitem').getByRole('link').nth(1);
    await expect(second).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(first).toBeFocused();
    // Moving along the shelf brings nothing down over the book in focus.
    await expect(tip(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/categories/fiction', { timeout: 8000 });
  });
});

test.describe('with a finger', () => {
  test.skip(({ isMobile }) => !isMobile, 'Phones only');

  test('a tap takes the book down, with a button to open it and one to put it back', async ({ page }) => {
    const errors = watchForErrors(page);
    await toShelf(page);
    await spine(page, PAKISTANI).tap();
    const book = page.getByRole('dialog', { name: /^Pakistani writing in English, Fiction, \d+ books?$/ });
    const open = book.getByRole('link', { name: 'Open Pakistani writing in English' });
    await expect(open).toBeFocused();
    await book.getByRole('button', { name: 'Put it back' }).tap();
    await expect(book).toHaveCount(0);
    await expect(spine(page, PAKISTANI)).toBeFocused();
    await expect(page).toHaveURL('/');

    await spine(page, PAKISTANI).tap();
    await open.tap();
    await expect(page).toHaveURL(PAKISTANI_URL, { timeout: 8000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Pakistani writing in English' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('the department buttons move the shelf, not the page', async ({ page }) => {
    await toShelf(page);
    const jump = shelf(page).getByRole('navigation', { name: 'Jump to a department' });
    await expect(jump.getByRole('link', { name: 'Fiction', exact: true })).toHaveAttribute('aria-current', 'true');
    const top = await page.evaluate(() => window.scrollY);
    await jump.getByRole('link', { name: 'Urdu books' }).tap();
    await expect(jump.getByRole('link', { name: 'Urdu books' })).toHaveAttribute('aria-current', 'true');
    await expect(spine(page, /^Urdu books .*\d+ books$/)).toBeInViewport();
    // The last one too, though the shelf ends before it can come all the way to the left.
    await jump.getByRole('link', { name: 'Non-fiction' }).tap();
    await expect(spine(page, /^Non-fiction \d+ books$/)).toBeInViewport();
    await expect(jump.getByRole('link', { name: 'Non-fiction' })).toHaveAttribute('aria-current', 'true');
    await expect(jump.locator('[aria-current]')).toHaveCount(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(top);
    await expect(page).toHaveURL('/');
  });
});

test('for people who turn motion off, a click goes straight to the category', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await toShelf(page);
  await spine(page, PAKISTANI).click();
  await expect(page).toHaveURL(PAKISTANI_URL);
  await context.close();
});

test('every name fits on its spine', async ({ page }) => {
  await toShelf(page);
  const cut = await shelf(page)
    .getByRole('listitem')
    .evaluateAll((books) =>
      books.flatMap((li) => {
        const name = li.querySelector<HTMLElement>('a > span > span > span')!;
        const fits =
          name.scrollHeight <= name.clientHeight + 1 && name.offsetWidth <= (li as HTMLElement).offsetWidth - 4;
        return fits ? [] : [name.textContent];
      }),
    );
  expect(cut).toEqual([]);
});
