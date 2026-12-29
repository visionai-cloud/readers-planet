import { expect, test, type Page } from '@playwright/test';
import { watchForErrors } from './errors';

test('home page shows the shelves from the catalog, without errors, out of search engines', async ({ page }) => {
  const errors = watchForErrors(page);
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every book is a world.');
  await expect(page.getByRole('region', { name: 'Buying from Readers Planet' })).toContainText('Cash on delivery');
  for (const shelf of ['Pick a world', 'New releases', 'Bestsellers', 'Urdu literature']) {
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
  await expect(shelf.getByRole('link', { name: 'Peer-e-Kamil', exact: true })).toBeVisible();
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

test('desktop: the header leads to the busiest shelves, and stays while the page scrolls', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Desktop only');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Categories' });
  await expect(nav.getByRole('link', { name: 'Urdu books' })).toHaveAttribute('href', '/categories/urdu-books');
  await expect(nav.getByRole('link', { name: 'Bestsellers' })).toHaveAttribute('href', '/books?sort=bestselling');
  await expect(nav.getByRole('button', { name: 'Browse categories' })).toBeVisible();
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Track your order' })).toHaveAttribute('href', '/track');
  await expect(header.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');

  await nav.getByRole('link', { name: 'Urdu books' }).click();
  await expect(page).toHaveURL('/categories/urdu-books');
  await expect(nav.getByRole('link', { name: 'Urdu books' })).toHaveAttribute('aria-current', 'page');
  await page.mouse.wheel(0, 1200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect(header.getByRole('link', { name: /^Cart/ })).toBeInViewport();
});

test('phones: the menu starts with the account', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones only: desktop has it in the header');
  await page.goto('/categories/fiction');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('dialog', { name: 'Browse' })
    .getByRole('link', { name: 'Sign in or create an account' })
    .click();
  await expect(page).toHaveURL('/sign-in?next=%2Fcategories%2Ffiction');
  await expect(page.getByRole('dialog', { name: 'Browse' })).toBeHidden();
});

test('Bestsellers puts the first book in front, ready to buy, and the next four in order', async ({ page }) => {
  await page.goto('/');
  const best = page.getByRole('region', { name: 'Bestsellers' });
  await expect(best.getByRole('list').getByRole('listitem')).toHaveCount(5);
  const first = best.getByRole('listitem').first();
  const title = (await first.getByRole('heading', { level: 3 }).textContent())!;
  // Add to cart, Order now or Pre-order, whichever its stock allows.
  await first.getByRole('button', { name: `: ${title}` }).click();
  await expect(page.getByRole('status').filter({ hasText: `${title} added` })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Cart, 1 book' })).toBeVisible();
});

test('Can’t find a book? fills in the title on the request page, without script too', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  const ask = page.getByRole('region', { name: 'Can’t find a book?' });
  await ask.getByLabel('Book title or author').fill('A book nobody stocks');
  await ask.getByRole('button', { name: 'Request a book' }).click();
  await expect(page).toHaveURL('/request-a-book?title=A+book+nobody+stocks');
  await expect(page.getByLabel(/^Book title/)).toHaveValue('A book nobody stocks');
  await context.close();
});

test.describe('the drawing', () => {
  const scene = (page: Page) => page.getByRole('img', { name: /^Drawing: a young woman/ });

  test('starts to move once the page has loaded, pauses, and draws itself again', async ({ page }) => {
    await page.goto('/');
    await expect(scene(page)).toBeVisible();
    const plays = await page.evaluate(() =>
      document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"'),
    );
    test.skip(!plays, 'This browser build has no H.264; the still picture stays');

    const pause = page.getByRole('button', { name: 'Pause the drawing' });
    await expect(pause).toBeVisible({ timeout: 15_000 });
    const film = page.locator('video').first();
    await pause.click();
    await expect(page.getByRole('button', { name: 'Play the drawing' })).toBeVisible();
    await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);

    // The drawing being drawn plays over it once, then hands back to the reader.
    const again = page.getByRole('button', { name: 'Draw it again' });
    await again.click();
    const drawing = page.locator('video').nth(1);
    await expect(drawing).toHaveCSS('opacity', '1');
    await expect(again).toHaveAttribute('aria-disabled', 'true');
    // Pressed again half way, from the keyboard too, it goes on: it doesn't start over.
    const time = () => drawing.evaluate((v: HTMLVideoElement) => v.currentTime);
    await expect.poll(time).toBeGreaterThan(0.5);
    const at = await time();
    await again.press('Enter');
    expect(await time()).toBeGreaterThanOrEqual(at);
    await expect(drawing).toHaveCSS('opacity', '0', { timeout: 15_000 });
    await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
  });

  test('stays a still picture for people who turn motion off, and no film is downloaded', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const films: string[] = [];
    page.on('request', (r) => void (r.url().includes('/art/') && films.push(r.url())));
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(scene(page)).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);
    expect(films).toEqual([]);
    await context.close();
  });
});

test('the search is in the hero on the home page and under the header everywhere else, never twice', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  await expect(page.getByRole('search')).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('search')).toHaveCount(1);
  // On phones the cart has its own bar, with a link to the search.
  for (const path of ['/categories/fiction', '/request-a-book', ...(isMobile ? [] : ['/cart'])]) {
    await page.goto(path);
    await expect(page.getByRole('main').getByRole('search')).toHaveCount(0);
    await expect(page.getByRole('search')).toHaveCount(1);
  }
});

test('desktop: Categories opens the mega menu under the header, not the phone drawer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop only');
  await page.goto('/');
  const trigger = page
    .getByRole('navigation', { name: 'Categories' })
    .getByRole('button', { name: 'Browse categories' });
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('dialog', { name: 'Browse' })).toHaveCount(0);
  const menu = page.getByRole('region', { name: 'Browse categories' });
  await expect(menu.getByRole('link', { name: 'Pakistani writing in English' })).toHaveAttribute(
    'href',
    '/categories/fiction/pakistani-writing-in-english',
  );

  // Pointing at a department shows its shelves.
  await menu.getByRole('button', { name: /^Non-fiction/ }).hover();
  await expect(menu.getByRole('link', { name: 'View all non-fiction' })).toHaveAttribute(
    'href',
    '/categories/non-fiction',
  );
  await expect(menu.getByRole('link', { name: 'Self-help', exact: true })).toHaveAttribute(
    'href',
    '/categories/non-fiction/self-help',
  );
  // Under each shelf, the shelves inside it (only those with books), then View all.
  await expect(menu.getByRole('link', { name: 'Habits and productivity' })).toHaveAttribute(
    'href',
    '/categories/non-fiction/self-help/habits-and-productivity',
  );
  await expect(menu.getByRole('link', { name: 'Mindfulness' })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'View all self-help' })).toHaveAttribute(
    'href',
    '/categories/non-fiction/self-help',
  );
  await expect(menu.getByRole('link', { name: /^See all \d+ categories A–Z$/ })).toHaveAttribute('href', '/categories');

  // Chosen with the keyboard, focus moves to its shelves; Escape closes and returns to the button.
  await menu.getByRole('button', { name: /^Urdu books/ }).press('Enter');
  await expect(menu.getByRole('link', { name: 'Urdu books', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  // Tabbing on past its last link closes it.
  await trigger.press('Enter');
  await menu.getByRole('link', { name: 'Authors A–Z' }).focus();
  await page.keyboard.press('Tab');
  await expect(menu).toBeHidden();

  // Following a link closes it.
  await trigger.click();
  await menu.getByRole('link', { name: 'Pakistani writing in English' }).click();
  await expect(page).toHaveURL('/categories/fiction/pakistani-writing-in-english');
  await expect(menu).toBeHidden();
});

test.describe('desktop: the mega menu after review', () => {
  test.skip(({ isMobile }) => isMobile, 'Desktop only');
  const open = async (page: Page) => {
    const trigger = page
      .getByRole('navigation', { name: 'Categories' })
      .getByRole('button', { name: 'Browse categories' });
    await trigger.click();
    return { trigger, menu: page.getByRole('region', { name: 'Browse categories' }) };
  };

  test('a link to the page already open still closes it', async ({ page }) => {
    await page.goto('/categories');
    const { menu } = await open(page);
    await menu.getByRole('link', { name: /^See all \d+ categories A–Z$/ }).click();
    await expect(menu).toBeHidden();
  });

  test('it links to the authors', async ({ page }) => {
    await page.goto('/');
    const { menu } = await open(page);
    await menu.getByRole('link', { name: 'Authors A–Z' }).click();
    await expect(page).toHaveURL('/authors');
  });

  test('tabbing back from the shelves keeps the department chosen', async ({ page }) => {
    await page.goto('/');
    const { menu } = await open(page);
    await menu.getByRole('button', { name: /^Urdu books/ }).press('Enter');
    const heading = menu.getByRole('link', { name: 'Urdu books', exact: true });
    await expect(heading).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(heading).toBeVisible();
    await expect(menu.getByRole('button', { name: /^Urdu books/ })).toHaveAttribute('aria-current', 'true');
  });

  test('crossing other departments on the way to the shelves doesn’t switch', async ({ page }) => {
    await page.goto('/');
    const { menu } = await open(page);
    const fiction = menu.getByRole('button', { name: /^Fiction/ });
    await expect(fiction).toHaveAttribute('aria-current', 'true');
    // From Fiction, quickly down across the rows below it and right, into the shelves.
    const from = (await fiction.boundingBox())!;
    const last = (await menu
      .getByRole('listitem')
      .filter({ has: page.getByRole('button') })
      .last()
      .boundingBox())!;
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.move(from.x + from.width + 120, last.y + last.height / 2, { steps: 6 });
    await expect(menu.getByRole('link', { name: 'Fiction', exact: true })).toBeVisible();
    await expect(fiction).toHaveAttribute('aria-current', 'true');
  });

  test('scrolling the page closes it', async ({ page }) => {
    await page.goto('/');
    const { menu } = await open(page);
    await page.mouse.move(700, 850);
    await page.mouse.wheel(0, 600);
    await expect(menu).toBeHidden();
  });
});

test('phones: the shelves inside each shelf on All categories are big enough to tap', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones only');
  await page.goto('/categories');
  const box = (await page.getByRole('link', { name: 'Habits and productivity' }).boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test('desktop: before its script runs, Browse categories leads to every category', async ({ browser, isMobile }) => {
  test.skip(isMobile, 'Desktop only');
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Categories' }).getByRole('link', { name: 'Browse categories' }).click();
  await expect(page).toHaveURL('/categories');
  await expect(page.getByRole('heading', { level: 1, name: 'All categories' })).toBeVisible();
  await context.close();
});

test('All categories lists each shelf with the shelves inside it', async ({ page }) => {
  await page.goto('/categories');
  const nonFiction = page.getByRole('region', { name: 'Non-fiction' });
  await expect(nonFiction.getByRole('link', { name: /^Self-help \d+ books?$/ })).toHaveAttribute(
    'href',
    '/categories/non-fiction/self-help',
  );
  await nonFiction.getByRole('link', { name: 'Habits and productivity' }).click();
  await expect(page).toHaveURL('/categories/non-fiction/self-help/habits-and-productivity');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Self-help');
  await expect(page.getByRole('link', { name: /^Atomic Habits/ }).first()).toBeVisible();
});

test('phones: search opens as a full screen, with each book’s edition, price and stock', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones only');
  await page.goto('/categories/fiction');
  const field = page.getByRole('combobox', { name: 'Search books' });
  await field.tap();
  const close = page.getByRole('button', { name: 'Close search' });
  await expect(close).toBeVisible();
  await expect(page.getByText('Search by title, author, ISBN or publisher.').filter({ visible: true })).toBeVisible();
  await field.fill('atomic');
  const book = page.getByRole('option', { name: /^Atomic Habits James Clear · Paperback, English/ });
  await expect(book).toContainText('In stock');
  await expect(page.getByRole('option', { name: 'See all results for “atomic”' })).toBeVisible();
  await close.click();
  await expect(close).toBeHidden();
  await expect(page).toHaveURL('/categories/fiction');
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

test('unknown pages return a real 404 with ways on', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await page.getByRole('main').getByRole('link', { name: 'All categories' }).click();
  await expect(page).toHaveURL('/categories');
});
