import { expect, test } from './fixtures';
import { sql } from './db';
import { watchForErrors } from './errors';
import { enrolledStaff } from './staff';

// The catalog editor, end to end: a book added in the admin appears in the store. It runs after the other projects
// (playwright.config.ts), so the store's book counts they check never include it, and it removes what it adds.

// The second test edits the book the first adds: a retry reruns both.
test.describe.configure({ mode: 'serial' });

const run = `${Date.now()}`;
const TITLE = `E2E book ${run}`;

const cleanUp = () =>
  sql(`DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE title LIKE 'E2E book %');
       DELETE FROM "Work" WHERE title LIKE 'E2E book %';
       DELETE FROM "Contributor" WHERE name LIKE 'E2E author %';
       DELETE FROM "Supplier" WHERE name LIKE 'E2E publisher %' OR name LIKE 'E2E supplier %';
       DELETE FROM "Publisher" WHERE name LIKE 'E2E publisher %';`);

test.beforeAll(cleanUp);
test.afterAll(cleanUp);

test('staff add a book with its author, category and an edition, and it goes on sale', async ({ page }) => {
  const errors = watchForErrors(page);
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Books and editions' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Books and editions');
  await page.getByRole('link', { name: 'Add a book' }).click();

  // A missing title is said next to the field, and nothing is saved.
  await page.getByRole('button', { name: 'Add book' }).click();
  await expect(page.getByText('Enter the title')).toBeVisible();
  await expect(page).toHaveURL('/admin/books/new');

  await page.getByLabel('Title', { exact: true }).fill(TITLE);
  await page.getByLabel('Add a person').fill(`E2E author ${run}`);
  await page.getByRole('button', { name: `Add “E2E author ${run}” as a new person` }).click();
  await expect(page.getByRole('list', { name: 'People on this book' })).toContainText(`E2E author ${run}`);
  await page.getByLabel('Main category').selectOption({ label: 'Non-fiction › History' });
  await page.getByRole('button', { name: 'Add book' }).click();

  await expect(page).toHaveURL(/\/admin\/books\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
  await expect(page.getByText('No editions yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Add an edition' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add an edition' });
  await expect(sheet.getByLabel('Title as printed', { exact: true })).toHaveValue(TITLE);
  await sheet.getByLabel('Publisher').fill(`E2E publisher ${run}`);
  await sheet.getByRole('button', { name: `Add “E2E publisher ${run}” as a new publisher` }).click();
  await expect(sheet.getByText(`E2E publisher ${run}`, { exact: true })).toBeVisible();
  // A new edition needs its supplier (staff only): here the publisher itself, in one tap.
  await sheet.getByLabel('Price (Rs)', { exact: true }).fill('1,250');
  await sheet.getByRole('button', { name: 'Add edition' }).click();
  await expect(sheet.getByText('Choose a supplier')).toBeVisible();
  await expect(sheet.getByLabel('Supplier', { exact: true })).toBeFocused();
  await sheet.getByRole('button', { name: `Buy from E2E publisher ${run}` }).click();
  await expect(sheet.getByRole('button', { name: 'Change supplier' })).toBeVisible();
  // A sale price above the price is refused next to the field.
  await sheet.getByLabel('Sale price (Rs)').fill('1,500');
  await sheet.getByLabel('Copies in stock').fill('7');
  await sheet.getByRole('button', { name: 'Add edition' }).click();
  await expect(sheet.getByText('The sale price must be below the normal price')).toBeVisible();
  await sheet.getByLabel('Sale price (Rs)').fill('');
  await sheet.getByRole('button', { name: 'Add edition' }).click();
  await expect(sheet).toBeHidden();

  const editions = page.getByRole('table');
  await expect(editions).toContainText('Rs 1,250');
  await expect(editions).toContainText('7 in stock');
  await expect(editions).toContainText('Default');
  // The Data check names what the new edition is missing (no ISBN or cover typed).
  await expect(page.getByRole('region', { name: 'Data check' })).toContainText('has no ISBN');

  // Found by its title in the list.
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}`);
  await expect(page.getByText(`1 book matching “${TITLE}”`)).toBeVisible();
  await expect(page.getByRole('link', { name: TITLE })).toBeVisible();

  // On the store, at the address made from its title.
  const res = await page.goto(`/books/e2e-book-${run}`);
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);
  await expect(page.getByText('Rs 1,250', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: `E2E author ${run}` }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('staff set the stock from the list, and open an edition from it', async ({ page }) => {
  const errors = watchForErrors(page);
  await enrolledStaff(page);
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}`);
  const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: /^Edit edition/ }) });
  await expect(row.getByText('In stock')).toBeVisible();
  const stock = page.getByRole('textbox', { name: new RegExp(`^Stock, ${TITLE}`) });
  await expect(stock).toHaveValue('7');

  await stock.fill('2');
  await stock.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Stock saved: 2' })).toBeAttached();
  await expect(row.getByText('Low')).toBeVisible();
  await page.reload();
  await expect(stock).toHaveValue('2');

  // The list refreshes after a save; a number typed before that refresh arrives is kept, not reset to the saved count.
  // This list's own refresh only (its search), not the links' prefetches, which may still be held when unrouted.
  const refresh = (url: URL) =>
    url.pathname === '/admin/books' && url.searchParams.get('q') === TITLE && url.searchParams.has('_rsc');
  await page.route(refresh, async (route) => {
    await new Promise((r) => setTimeout(r, 1_000));
    await route.continue();
  });
  await stock.fill('6');
  await stock.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Stock saved: 6' })).toBeAttached();
  const refreshed = page.waitForResponse((res) => refresh(new URL(res.url())));
  await stock.fill('3');
  await refreshed;
  // The refreshed list is in: 6 copies are no longer low.
  await expect(row.getByText('In stock')).toBeVisible();
  await expect(stock).toHaveValue('3');
  await page.unroute(refresh);
  await stock.fill('2');
  await stock.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Stock saved: 2' })).toBeAttached();

  // While a save is on its way the field can't change, so nothing typed then is lost (or shown as saved when it isn't).
  await page.route('**/stock', async (route) => {
    await new Promise((r) => setTimeout(r, 1_000));
    await route.continue();
  });
  await stock.fill('4');
  await stock.press('Enter');
  await expect(stock).toHaveAttribute('readonly', '');
  await stock.press('Backspace');
  await stock.press('6');
  await expect(stock).toHaveValue('4');
  await expect(stock).not.toHaveAttribute('readonly');
  await expect(stock).toHaveValue('4');
  await page.unroute('**/stock');
  await stock.fill('2');
  await stock.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Stock saved: 2' })).toBeAttached();

  // An order took a copy since the list was loaded: the count isn't overwritten, and the field shows it as it is now.
  sql(`UPDATE "Edition" SET "stockQty" = 1 WHERE "workId" IN (SELECT id FROM "Work" WHERE title = '${TITLE}')`);
  await stock.fill('9');
  await stock.press('Tab');
  await expect(row.getByRole('alert')).toContainText('The stock changed to 1 meanwhile');
  await expect(stock).toHaveValue('1');
  await expect(stock).toHaveAttribute('aria-invalid', 'true');
  // Escape puts back the count shown.
  await stock.fill('abc');
  await stock.press('Escape');
  await expect(stock).toHaveValue('1');

  await row.getByRole('link', { name: /^Edit edition/ }).click();
  await expect(page).toHaveURL(/\/admin\/books\/[0-9a-f-]{36}\?edition=[0-9a-f-]{36}$/);
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByLabel('Copies in stock')).toHaveValue('1');
  // Fully open (its slide-in done) before closing it, as a person would.
  await expect(sheet).toHaveAttribute('data-open', '');
  await expect(sheet).not.toHaveAttribute('data-starting-style');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/books\/[0-9a-f-]{36}$/);
  // Accepted 409 answers show in the console as failed requests; anything else is a real error.
  expect(errors.filter((e) => !/^409 .*\/stock$/.test(e))).toEqual([]);
});

test('staff change a price and the stock, and hide an edition', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}`);
  await page.getByRole('link', { name: TITLE }).click();
  await page.getByRole('button', { name: /^Edit .* edition$/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('This is the default edition.')).toBeVisible();
  await sheet.getByLabel('Sale price (Rs)').fill('999');
  await sheet.getByLabel('Copies in stock').fill('3');
  await sheet.getByRole('button', { name: 'Save edition' }).click();
  await expect(sheet).toBeHidden();
  const editions = page.getByRole('table');
  await expect(editions).toContainText('Rs 999');
  await expect(editions).toContainText('Low: 3 left');

  // A cover: the wrong kind of file is refused before uploading; an image is stored and can be removed.
  await page.getByRole('button', { name: /^Edit .* edition$/ }).click();
  const panel = page.getByRole('dialog');
  await panel.getByLabel('Upload a cover').setInputFiles({
    name: 'cover.gif',
    mimeType: 'image/gif',
    buffer: Buffer.from('GIF89a'),
  });
  await expect(panel.getByRole('alert')).toHaveText('Choose a JPEG, PNG or WebP image.');
  await panel.getByLabel('Upload a cover').setInputFiles({
    name: 'cover.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2_000, 9)]),
  });
  await expect(panel.getByRole('status')).toHaveText('Cover saved.');
  await expect(panel.getByText('Shown on the store.')).toBeVisible();
  const stored = (await (await page.request.get('http://localhost:54999/stored')).json()) as string[];
  expect(stored.some((path) => /^covers\/editions\/[0-9a-f-]{36}\/[0-9a-f]{16}\.jpg$/.test(path))).toBe(true);
  await panel.getByRole('button', { name: 'Remove cover' }).click();
  await expect(panel.getByRole('status')).toHaveText('Cover removed.');

  // Look inside: two pages go in at once, one gets a caption and moves, one goes; a YouTube link is kept in one form.
  const look = panel.getByRole('group', { name: 'Look inside' });
  const page1 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2_000, 1)]);
  const page2 = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2_000, 2)]);
  await look.getByLabel('Add pages').setInputFiles([
    { name: 'contents.jpg', mimeType: 'image/jpeg', buffer: page1 },
    { name: 'chapter-1.png', mimeType: 'image/png', buffer: page2 },
  ]);
  await expect(look.getByRole('status')).toHaveText('2 pages added.');
  await expect(look.getByText('(2 of 20)')).toBeVisible();
  await look.getByLabel('Page 1 caption').fill('Contents');
  // Enter saves the caption, not the edition's form around it.
  await look.getByLabel('Page 1 caption').press('Enter');
  await expect(look.getByRole('status')).toHaveText('Caption saved.');
  await expect(panel).toBeVisible();
  await look.getByRole('button', { name: /^Later\s*: move page 1 down$/ }).click();
  await expect(look.getByRole('status')).toHaveText('Page moved later.');
  await expect(look.getByLabel('Page 2 caption')).toHaveValue('Contents');
  await look.getByLabel('Flip-through video').fill('https://vimeo.com/123456');
  await look.getByRole('button', { name: 'Save video' }).click();
  await expect(look.getByRole('alert')).toHaveText(
    'Paste a YouTube link, like youtube.com/watch?v=… or youtube.com/shorts/…',
  );
  await look.getByLabel('Flip-through video').fill('https://youtu.be/dQw4w9WgXcQ?si=e2e');
  await look.getByRole('button', { name: 'Save video' }).click();
  await expect(look.getByRole('status')).toHaveText('Video saved.');
  await expect(look.getByLabel('Flip-through video')).toHaveValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  // The store has them, in their order (its pages follow within the store's minute), each file in storage.
  const onStore = await (await page.request.get(`/api/v1/works/e2e-book-${run}`)).json();
  expect(onStore.editions[0]).toMatchObject({
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    samplePages: [{ caption: null }, { caption: 'Contents' }],
  });
  const files = (await (await page.request.get('http://localhost:54999/stored')).json()) as string[];
  for (const { path } of onStore.editions[0].samplePages as { path: string }[]) {
    expect(path).toMatch(/^editions\/[0-9a-f-]{36}\/pages\/[0-9a-f]{16}\.(jpg|png)$/);
    expect(files).toContain(`covers/${path}`);
  }
  await look.getByRole('button', { name: /^Remove\s+page 1$/ }).click();
  await expect(look.getByRole('status')).toHaveText('Page removed.');
  await expect(look.getByText('(1 of 20)')).toBeVisible();
  await expect(look.getByLabel('Page 1 caption')).toHaveValue('Contents');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  await page.getByRole('button', { name: /^Edit .* edition$/ }).click();
  await page.getByRole('dialog').getByLabel('Show on the store').uncheck();
  await page.getByRole('dialog').getByRole('button', { name: 'Save edition' }).click();
  await expect(editions).toContainText('Hidden');
  // The catalog API drops it at once; store pages follow within a minute, their cache (docs/API.md).
  const res = await page.request.get(`/api/v1/works/e2e-book-${run}`);
  expect(res.status()).toBe(404);
});

test('unsaved changes stay unless staff choose to discard them', async ({ page }) => {
  await enrolledStaff(page);
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}`);
  await page.getByRole('link', { name: TITLE }).click();

  // The edition panel: Esc asks first.
  await page.getByRole('button', { name: /^Edit .* edition$/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Copies in stock').fill('40');
  page.once('dialog', (d) => void d.dismiss());
  await page.keyboard.press('Escape');
  await expect(sheet.getByLabel('Copies in stock')).toHaveValue('40');
  page.once('dialog', (d) => void d.accept());
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // The book form: a link inside the admin asks first too.
  await page.getByLabel('Description').fill('Changed, not saved');
  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Books and editions' }).click();
  await expect(page).toHaveURL(/\/admin\/books\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel('Description')).toHaveValue('Changed, not saved');
});

test('a second click on "Add book" while the new book opens adds nothing', async ({ page }) => {
  const title = `E2E book ${run} once`;
  await enrolledStaff(page);
  await page.goto('/admin/books/new');
  await page.getByLabel('Title', { exact: true }).fill(title);
  // A slow connection: the new book's page takes a while to arrive after it is saved.
  await page.route(/\/admin\/books\/[0-9a-f-]{36}/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.continue();
  });
  const add = page.getByRole('button', { name: /^(Add book|Saving…)$/ });
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/v1/admin/catalog/works') && r.status() === 201);
  await add.click();
  await saved;
  await add.click({ force: true, timeout: 1_000 }).catch(() => {});
  await expect(page).toHaveURL(/\/admin\/books\/[0-9a-f-]{36}$/, { timeout: 10_000 });
  await page.unrouteAll();
  await page.goto(`/admin/books?q=${encodeURIComponent(title)}`);
  await expect(page.getByRole('status')).toHaveText(`1 book matching “${title}”`);
});

test('staff import books from a spreadsheet: checked first, and only saved without errors', async ({ page }) => {
  const title = `E2E book ${run} imported`;
  const header = 'ISBN,Title,Title (Urdu),Author,Language,Format,Publisher,Supplier,Price,Sale price,Stock,Category';
  const good = `,${title},,E2E author ${run} import,English,Paperback,E2E publisher ${run} import,E2E supplier ${run},999,,5,non-fiction/history`;
  const csv = (...rows: string[]) => ({
    name: 'books.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from([header, ...rows].join('\r\n')),
  });

  await enrolledStaff(page);
  await page.goto('/admin/books');
  await page.getByRole('link', { name: 'Import from a spreadsheet' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Import from a spreadsheet');
  await expect(page.getByRole('link', { name: 'Download the template' })).toHaveAttribute(
    'download',
    'readers-planet-import-template.csv',
  );

  await page.getByLabel('Choose a CSV file').setInputFiles(csv(good, '123,Bad row,,,,,,,500,,,'));
  await expect(page.getByText('This file has: 1 new book, 1 error')).toBeVisible();
  await expect(page.getByRole('row', { name: /Bad row/ })).toContainText('ISBN: not a valid ISBN-10 or ISBN-13');
  await expect(page.getByRole('button', { name: /^Import / })).toBeDisabled();

  await page.getByLabel('Choose another file').setInputFiles(csv(good));
  await expect(page.getByText('This file has: 1 new book')).toBeVisible();
  await page.getByRole('button', { name: 'Import 1 change' }).click();
  await expect(page.getByText('Saved: 1 new book')).toBeVisible();

  await page.getByRole('link', { name: 'Go to books and editions' }).click();
  await page.getByLabel('Search', { exact: true }).fill(title);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('link', { name: title })).toBeVisible();
  await expect(page.getByRole('table')).toContainText('Rs 999');
});

test('staff tick books in the list to hide or show them, move them, put them on sale, or set their stock', async ({
  page,
}) => {
  await enrolledStaff(page);
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}`);
  // Other books from these tests share the start of the title: this one, exactly.
  const book = page.getByRole('rowgroup').filter({ has: page.getByRole('link', { name: TITLE, exact: true }) });
  const box = page.getByRole('checkbox', { name: `Select ${TITLE}`, exact: true });
  const bar = page.getByRole('region', { name: 'Books ticked' });
  await expect(bar).toBeHidden();
  await box.check();
  await expect(bar).toContainText('1 book ticked');

  await bar.getByRole('button', { name: 'Hide from store' }).click();
  await expect(page.getByText('1 book hidden from the store.')).toBeVisible();
  await expect(book).toContainText('Hidden from the store');
  // Done: the box is cleared, and the bar goes.
  await expect(box).not.toBeChecked();
  await expect(bar).toBeHidden();

  // The hidden books only: shown, they leave this list, and what happened is still said.
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}&status=hidden`);
  await expect(book).toBeVisible();
  await page.getByRole('checkbox', { name: 'Select every book on this page' }).check();
  await bar.getByRole('button', { name: 'Show on store' }).click();
  await expect(page.getByText('No books match this search.')).toBeVisible();
  await expect(page.getByText('1 book shown on the store.')).toBeVisible();
  await page.goto(`/admin/books?q=${encodeURIComponent(TITLE)}`);
  await expect(book).not.toContainText('Hidden from the store');

  await box.check();
  await bar.getByRole('button', { name: 'Move to category' }).click();
  await expect(page.getByText('Choose a category first.')).toBeVisible();
  await bar.getByLabel('Category').selectOption({ label: 'Fiction › Classics' });
  page.once('dialog', (d) => void d.accept());
  await bar.getByRole('button', { name: 'Move to category' }).click();
  await expect(page.getByText('1 book moved to Fiction › Classics.')).toBeVisible();
  await expect(book).toContainText('Fiction › Classics');

  // On sale at 10% off: Rs 1,250 becomes Rs 1,125, replacing the Rs 999 set by hand. Then back to full price.
  await box.check();
  await bar.getByRole('button', { name: 'Put on sale' }).click();
  await expect(page.getByText('Enter how much off: 1% to 90%.')).toBeVisible();
  await bar.getByLabel('% off').fill('10');
  page.once('dialog', (d) => void d.accept());
  await bar.getByRole('button', { name: 'Put on sale' }).click();
  await expect(page.getByText('1 book put on sale at 10% off.')).toBeVisible();
  await expect(book).toContainText('Rs 1,125');
  await box.check();
  page.once('dialog', (d) => void d.accept());
  await bar.getByRole('button', { name: 'End sale' }).click();
  await expect(page.getByText('1 book taken off sale.')).toBeVisible();
  await expect(book).not.toContainText('Rs 1,125');

  // Set stock: every edition of the book gets the number, asked first.
  await box.check();
  await bar.getByRole('button', { name: 'Set stock' }).click();
  const askCopies = page.getByText('Enter the copies in stock: a whole number from 0 to 1,000,000.');
  await expect(askCopies).toBeVisible();
  // A comma alone isn't 0 copies.
  await bar.getByLabel('Copies').fill(',');
  await bar.getByRole('button', { name: 'Set stock' }).click();
  await expect(askCopies).toBeVisible();
  await bar.getByLabel('Copies').fill('9');
  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.accept();
  });
  await bar.getByRole('button', { name: 'Set stock' }).click();
  await expect(page.getByText('1 book set to 9 copies in stock.')).toBeVisible();
  expect(asked).toMatch(/^Set the stock of 1 book to 9 copies\?/);
  // This book's own rows: another test's book ("… imported") starts with the same title.
  await expect(book.getByRole('textbox', { name: /^Stock, / }).first()).toHaveValue('9');
});

test('a shopper looks inside a book: its video loads from YouTube only when they press Play', async ({ page }) => {
  // A book of its own, never shown before, so the store's minute of cache can't hide the video (a Short).
  const slug = `e2e-book-look-${run}`;
  sql(`INSERT INTO "Work" (id, slug, title, "originalLanguage", "updatedAt")
         VALUES (gen_random_uuid(), '${slug}', 'E2E book look inside ${run}', 'en', now());
       INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary")
         SELECT w.id, c.id, true FROM "Work" w, "Category" c WHERE w.slug = '${slug}' AND c.path = 'non-fiction/history';
       INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa", "stockQty",
                              "isDefault", "videoUrl", "updatedAt")
         SELECT gen_random_uuid(), w.id, w.title, 'en', 'PAPERBACK', 100000, 5, true,
                'https://www.youtube.com/shorts/dQw4w9WgXcQ', now()
         FROM "Work" w WHERE w.slug = '${slug}';`);
  // A stand-in for YouTube's player, so the test needs no network; and a record of when it is asked for.
  const youtube: string[] = [];
  await page.route('https://www.youtube-nocookie.com/**', (route) => {
    youtube.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Player</title>' });
  });

  await page.goto(`/books/${slug}`);
  const section = page.getByRole('region', { name: 'Look inside' });
  await expect(section).toBeVisible();
  // The way in under the cover leads to it.
  await page.getByRole('link', { name: /^Video\s*: the flip-through video$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/books/${slug}#look-inside$`));
  expect(youtube).toEqual([]);

  await section.getByRole('button', { name: /^Flip-through video\s*: play it$/ }).click();
  const player = page.getByRole('dialog', { name: 'Flip-through video' });
  const frame = player.locator('iframe');
  await expect(frame).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1',
  );
  await expect(frame).toHaveAttribute('title', `Flip-through video of E2E book look inside ${run}`);
  await expect.poll(() => youtube.length).toBe(1);
  // Closed, the player goes (and the video stops).
  await page.keyboard.press('Escape');
  await expect(player).toBeHidden();
  await expect(page.locator('iframe')).toHaveCount(0);
});
