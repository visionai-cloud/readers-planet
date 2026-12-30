import { expect, test } from './fixtures';
import { sql } from './db';
import { enrolledStaff } from './staff';

// Print on demand, end to end: staff set the rates and open it, a customer prices a book and sends the PDF (signed in,
// so it shows in their account too), staff check it and ask for payment, and the customer's page shows the final
// price. It opens print on demand (links appear across the store), so it runs with the other tests that change the
// store, and closes it again after.

test.describe.configure({ mode: 'serial' });

const cleanUp = () =>
  sql(`DELETE FROM "PrintJob" WHERE "customerName" LIKE 'E2E print customer%';
       DELETE FROM "PrintSettings";
       DELETE FROM "User" WHERE email LIKE 'e2e-print-%';`);
test.beforeAll(cleanUp);
test.afterAll(cleanUp);

let jobUrl = '';

test('staff set the print rates and open print on demand', async ({ page }) => {
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Print rates' }).click();
  const set = (label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value);
  // Price per page by inside and paper; blank where that paper isn't offered.
  const pages: [string, string, string, string][] = [
    ['Black and white', '1.60', '1.90', '2.10'],
    ['Standard colour', '6', '6.50', ''],
    ['Premium colour', '', '11', ''],
  ];
  for (const [inside, ...prices] of pages) {
    for (const [i, paper] of ['70 gsm white', '80 gsm white', '80 gsm cream'].entries()) {
      await set(`${inside}, ${paper}`, prices[i]!);
    }
  }
  for (const [size, x] of [
    ['A5', '1'],
    ['6 × 9 in', '1.08'],
    ['B5', '1.25'],
    ['A4', '1.7'],
  ] as const) {
    await set(size, x);
  }
  for (const [binding, price, fewest, most] of [
    ['Paperback', '150', '24', '800'],
    ['Hardcover', '550', '48', '800'],
    ['Spiral', '180', '24', '300'],
  ] as const) {
    await set(`${binding} (Rs)`, price);
    await set(`${binding}: fewest pages`, fewest);
    await set(`${binding}: most pages`, most);
  }
  await set('Matte cover (Rs)', '30');
  await set('Gloss cover (Rs)', '20');
  await set('Discount 1: from copies', '10');
  await set('Discount 1: percent off', '10');
  await page.getByLabel('Show print on demand in the store').check();
  await page.getByRole('button', { name: 'Save rates' }).click();
  await expect(page.getByRole('status')).toHaveText(/Saved\. Customers see these prices/);
});

test('a customer prices a book and sends the PDF', async ({ page }) => {
  // Store pages follow staff changes within a minute, their cache (docs/API.md): wait for print on demand to open.
  test.setTimeout(150_000);
  await expect
    .poll(async () => (await page.request.get('/print')).status(), { timeout: 90_000, intervals: [5_000] })
    .toBe(200);
  // Signed in: the job also shows in their account.
  await page.goto('/sign-in?next=%2Fprint');
  await page
    .getByRole('group', { name: 'Sign in or create an account' })
    .getByRole('button', { name: 'Create account' })
    .click();
  await page.getByLabel('Your name').fill('E2E print customer');
  await page.getByLabel('Email address').fill(`e2e-print-${Date.now()}@example.test`);
  await page.getByLabel('Password').fill('e2e print customer password');
  await page.getByRole('form', { name: 'Create account' }).getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL('/print');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Print your book, from a single copy');
  // 200 pages, A5, paperback, black and white on 80 gsm, matte: Rs 380 printing + Rs 180 binding and cover.
  const book = page.getByRole('region', { name: 'Your book' });
  await expect(book).toContainText('Rs 560');
  await page.getByLabel('Copies').fill('10');
  await page.getByLabel('Copies').press('Enter');
  await expect(book).toContainText('Quantity discount (10%)');
  await expect(book).toContainText('Rs 5,040');
  // The book on the bench is drawn from the same choices.
  const bench = page.getByRole('img', { name: /^Drawing: your book/ });
  await expect(bench).toContainText('10 copies');
  await expect(page.getByText('Your book', { exact: true }).first()).toBeVisible();

  await page.getByLabel('Book title').fill('E2E Novel');
  // Written on its cover as it is typed.
  await expect(page.getByText('E2E Novel', { exact: true })).toBeVisible();
  await page.getByLabel('Inside pages (PDF)').setInputFiles({
    name: 'novel.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n'),
  });
  await expect(page.getByText('novel.pdf')).toBeVisible();
  await page.getByLabel('Full name').fill('E2E print customer');
  await page.getByLabel('Mobile number').fill('0300 7654321');
  await page.getByLabel('City').fill('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 7, Street 9');
  await page.getByRole('button', { name: 'Send for checking' }).click();

  await expect(page).toHaveURL(/\/print\/jobs\/\d+\?t=/);
  jobUrl = page.url();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E Novel');
  await expect(page.getByText('Checking your files', { exact: true })).toBeVisible();
  await expect(page.getByText(/Inside pages: received · Cover: not sent yet/)).toBeVisible();
  await expect(page.getByText(/^Rs 5,040 from the calculator/)).toBeVisible();

  // Their account lists it: where it has got to, the quote, and the way back to its page.
  await page.goto('/account');
  await page.getByRole('navigation', { name: 'Your account' }).getByRole('link', { name: 'Print jobs' }).click();
  await expect(page).toHaveURL('/account/print-jobs');
  const job = page.getByRole('article', { name: 'E2E Novel' });
  await expect(job).toContainText('Checking your files');
  await expect(job).toContainText('Quote Rs 5,040');
  await expect(job).toContainText('10 copies');
  await job.getByRole('link', { name: /^See this job/ }).click();
  await expect(page).toHaveURL(jobUrl);
});

test('on a phone the bench stays in view over the choices, and nothing scrolls sideways', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto('/print');
  const bench = page.getByRole('img', { name: /^Drawing: your book/ });
  const finish = page.getByRole('group', { name: 'Cover finish' });
  await finish.scrollIntoViewIfNeeded();
  await finish.getByText('Gloss').click();
  await expect(finish.getByRole('radio', { name: /Gloss/ })).toBeChecked();
  await expect(bench).toBeInViewport({ ratio: 0.9 });
  // The form covers it: there it would be in the way.
  await page.getByLabel('House, street and block').click();
  const field = (await page.getByLabel('House, street and block').boundingBox())!;
  const onTop = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.id,
    [field.x + field.width / 2, field.y + field.height / 2],
  );
  expect(onTop).toBe('line1');
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  await context.close();
});

test('staff check the job and ask for payment; the customer sees the final price', async ({ page }) => {
  await enrolledStaff(page);
  await page
    .getByRole('navigation', { name: 'Admin' })
    .getByRole('link', { name: /Print jobs/ })
    .click();
  // The board: the job waits in To check, marked, with its file sent.
  const card = page.getByRole('region', { name: /^To check/ }).getByRole('link', { name: /E2E Novel/ });
  await expect(card).toContainText('Files to check');
  await card.click();
  await page.getByLabel('Final price (Rs)').fill('5,300');
  await page.getByLabel('Message for the customer').fill('Proof photo sent on WhatsApp. Delivery included.');
  await page.getByRole('button', { name: 'Send for payment' }).click();
  await expect(page.getByRole('status')).toHaveText('Moved to ready to pay.');
  await page.goto('/admin/print');
  await expect(page.getByRole('region', { name: /^Awaiting payment/ })).toContainText('E2E Novel');
  // On a phone the board scrolls across by itself; the page doesn't.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.goto(jobUrl);
  await expect(page.getByText('Ready to pay', { exact: true })).toBeVisible();
  await expect(page.getByText('Proof photo sent on WhatsApp. Delivery included.')).toBeVisible();
  await expect(page.getByText('Rs 5,300', { exact: true })).toBeVisible();
});
