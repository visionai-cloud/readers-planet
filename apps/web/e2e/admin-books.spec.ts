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
  // A sale price above the price is refused next to the field.
  await sheet.getByLabel('Price (Rs)', { exact: true }).fill('1,250');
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
  const header = 'ISBN,Title,Title (Urdu),Author,Language,Format,Publisher,Price,Sale price,Stock,Category';
  const good = `,${title},,E2E author ${run} import,English,Paperback,E2E publisher ${run} import,999,,5,non-fiction/history`;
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

  await page.getByLabel('Choose a CSV file').setInputFiles(csv(good, '123,Bad row,,,,,,500,,,'));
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

test('staff tick books in the list to hide or show them, move them to a category, or put them on sale', async ({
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
});
