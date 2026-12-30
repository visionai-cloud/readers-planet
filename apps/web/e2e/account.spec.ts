import type { Page } from '@playwright/test';
import { sql } from './db';
import { watchForErrors } from './errors';
import { expect, test } from './fixtures';
import { enrolledStaff } from './staff';

// Customer accounts, end to end: sign-up, the wishlist, checkout signed in (the order in the account, the address
// saved and used again), and a password reset by email. Runs with the tests that change stock, and puts back what
// its orders took.

test.describe.configure({ mode: 'serial' });
const run = Date.now();
const email = (who: string) => `e2e-account-${who}-${run}@example.test`;
const PASSWORD = 'a sample password';

test.afterAll(() =>
  sql(`UPDATE "Edition" e SET "stockQty" = e."stockQty" + taken.n
         FROM (SELECT i."editionId", sum(i."stockTaken") AS n FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
               WHERE o.status <> 'CANCELLED' AND o."customerName" LIKE 'E2E account%' GROUP BY i."editionId") AS taken
         WHERE taken."editionId" = e.id;
       DELETE FROM "Review" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerName" LIKE 'E2E account%');
       DELETE FROM "Order" WHERE "customerName" LIKE 'E2E account%';
       DELETE FROM "User" WHERE email LIKE 'e2e-account-%';`),
);

async function createAccount(page: Page, who: string, name = 'E2E account holder') {
  await page
    .getByRole('group', { name: 'Sign in or create an account' })
    .getByRole('button', { name: 'Create account' })
    .click();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email address').fill(email(who));
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('form', { name: 'Create account' }).getByRole('button', { name: 'Create account' }).click();
}

test('the account pages need signing in, and come back to the page asked for', async ({ page }) => {
  await page.goto('/account/addresses');
  await expect(page).toHaveURL('/sign-in?next=%2Faccount%2Faddresses');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in or create an account');
  await createAccount(page, 'redirect');
  await expect(page).toHaveURL('/account/addresses');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Addresses');
  await expect(page.getByRole('link', { name: 'Your account, E2E account holder' })).toBeVisible();
});

test('a sign-out that doesn’t reach the shop says so, and stays signed in rather than pretend', async ({ page }) => {
  await page.goto('/sign-in');
  await createAccount(page, 'signout');
  await expect(page).toHaveURL('/account');
  await page.route('**/api/account/auth/sign-out', (route) => route.abort('internetdisconnected'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('navigation', { name: 'Your account' }).getByRole('alert')).toContainText(
    'You’re still signed in',
  );
  await expect(page).toHaveURL('/account');

  await page.unroute('**/api/account/auth/sign-out');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: 'Sign in', exact: true }).first()).toBeVisible();
});

test('the reader’s card is written as an account is made, and heads the account’s menu', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/sign-in?mode=create');
  const card = page.getByRole('complementary', { name: 'Your reader’s card' });
  await expect(card.getByRole('listitem')).toHaveCount(3);
  await page.getByLabel('Your name').fill('E2E card holder');
  await page.getByLabel('Email address').fill(email('card'));
  await expect(card).toContainText('E2E card holder');
  await expect(card).toContainText(email('card'));
  // The password is never on it.
  await page.getByLabel('Password').fill(PASSWORD);
  await expect(card).not.toContainText(PASSWORD);
  await page.getByRole('form', { name: 'Create account' }).getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL('/account');
  const menu = page.getByRole('navigation', { name: 'Your account' });
  await expect(menu).toContainText('E2E card holder');
  await expect(menu.getByRole('link', { name: 'Orders' })).toHaveAttribute('aria-current', 'page');
  await menu.getByRole('link', { name: 'Addresses' }).click();
  await expect(page).toHaveURL('/account/addresses');
  await expect(menu.getByRole('link', { name: 'Addresses' })).toHaveAttribute('aria-current', 'page');
  await expect(menu.getByRole('link', { name: 'Orders' })).not.toHaveAttribute('aria-current', 'page');

  // The longest name stays inside the card.
  const longest = 'Muhammad Abdur Rahman Siddiqui-Chaudhry of Bahawalpur and also of Rahim Yar Khan';
  await page.goto('/account/profile');
  await page.getByLabel('Your name').fill(longest);
  await page.getByRole('button', { name: 'Save details' }).click();
  const written = menu.getByText(longest);
  await expect(written).toBeVisible();
  expect((await written.boundingBox())!.width).toBeLessThan(260);

  // Phones: the menu slides to the page that is open.
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/account/profile');
  await expect(menu.getByRole('link', { name: 'Profile' })).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});

/** The wishlist itself: a guest's page has a shelf of new releases under it. */
const onList = (page: Page) => page.getByRole('list', { name: 'Books on your wishlist' });

test('a guest keeps a wishlist on the device, and creating an account keeps it for good', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/categories/non-fiction');
  const heart = page.getByRole('button', { name: 'Save Atomic Habits to wishlist' }).first();
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Saved Atomic Habits on this device')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wishlist, 1 book' })).toBeVisible();

  // Kept in this browser: the wishlist page shows it, and says how to keep it.
  await page.getByRole('link', { name: 'Wishlist, 1 book' }).click();
  await expect(page).toHaveURL('/wishlist');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wishlist (1)');
  await expect(onList(page)).toContainText('Atomic Habits');
  await expect(page.getByRole('heading', { name: 'Saved on this device' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Share list on WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/\?text=My%20Readers%20Planet%20wishlist%3A/,
  );

  // Creating an account takes it in: the account's wishlist has it, and the browser's is cleared.
  await page.getByRole('link', { name: 'Create account' }).click();
  await createAccount(page, 'wishlist');
  await expect(page).toHaveURL('/account/wishlist');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wishlist (1)');
  await expect(onList(page)).toContainText('Atomic Habits');
  expect((await page.context().cookies()).find((c) => c.name === 'rp-wishlist')).toBeUndefined();
  // The public address now leads to the account's.
  await page.goto('/wishlist');
  await expect(page).toHaveURL('/account/wishlist');

  // If the store can't tell who is signed in (a bad connection), the account's list stays as the page showed it.
  await page.route('**/api/v1/session', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await expect(onList(page)).toContainText('Atomic Habits');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wishlist (1)');
  await page.unroute('**/api/v1/session');
  await page.reload();

  // Off the list from its own heart: the card goes, and the list says it's empty.
  await page.getByRole('button', { name: 'Save Atomic Habits to wishlist' }).click();
  await expect(page.getByText('Removed Atomic Habits from your wishlist')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Atomic Habits', exact: true })).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your wishlist is empty');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your wishlist is empty');
  expect(errors).toEqual([]);
});

test('a book the shop no longer shows drops off a guest’s wishlist', async ({ page, context }) => {
  await context.addCookies([
    { name: 'rp-wishlist', value: 'no-longer-sold.atomic-habits', url: 'http://localhost:3000' },
  ]);
  await page.goto('/wishlist');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wishlist (1)');
  await expect(page.getByRole('link', { name: 'Wishlist, 1 book' })).toBeVisible();
  await expect
    .poll(async () => (await context.cookies()).find((c) => c.name === 'rp-wishlist')?.value)
    .toBe('atomic-habits');
});

test('signed in at checkout, the order shows in the account and the address is kept for next time', async ({
  page,
}) => {
  const errors = watchForErrors(page);
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await page.getByRole('link', { name: 'Sign in', exact: true }).last().click();
  await expect(page).toHaveURL('/sign-in?next=%2Fcheckout');
  await createAccount(page, 'checkout', 'E2E account buyer');
  await expect(page).toHaveURL('/checkout');
  await expect(page.getByText('Signed in as E2E account buyer.')).toBeVisible();
  // From the account: the name and email; no address saved yet.
  await expect(page.getByLabel('Full name')).toHaveValue('E2E account buyer');
  await expect(page.getByLabel('Email (optional)')).toHaveValue(email('checkout'));

  await page.getByLabel('Mobile number').fill(`03${String(run).slice(-9)}`);
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Model Town');
  await page.getByLabel('House, street and block').fill('House 7, Street 3');
  const keep = page.getByRole('checkbox', { name: 'Save this address to my account' });
  await expect(keep).toBeChecked();
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Delivery to Lahore');
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  const number = /\/orders\/(\d+)/.exec(page.url())![1];

  await page.goto('/account');
  const order = page.getByRole('article', { name: `Order RP-${number}` });
  await expect(order).toContainText('Atomic Habits');
  await expect(order).toContainText('Waiting for our call');
  await order.getByRole('link', { name: `View details of order RP-${number}` }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?t=`));
  await expect(page.getByText(new RegExp(`^Order RP-${number}`))).toBeVisible();

  await page.goto('/account/addresses');
  await expect(page.getByRole('listitem').filter({ hasText: /House 7, Street 3\s*Model Town, Lahore/ })).toContainText(
    'Default',
  );

  // The next checkout starts from it.
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await expect(page.getByLabel('House, street and block')).toHaveValue('House 7, Street 3');
  await expect(page.getByLabel('City')).toHaveValue('Lahore');
  await expect(page.getByRole('checkbox', { name: 'Save this address to my account' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a guest who creates an account from the order page finds the order in it', async ({ page }) => {
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  const phone = `03${String(run + 7).slice(-9)}`;
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByLabel('Full name').fill('E2E account claimer');
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg III');
  await page.getByLabel('House, street and block').fill('House 9');
  await expect(page.getByRole('complementary', { name: 'Order summary' })).toContainText('Delivery to Lahore');
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  const number = /\/orders\/(\d+)/.exec(page.url())![1];

  await page.getByRole('link', { name: 'Create my account' }).click();
  await createAccount(page, 'claim', 'E2E account claimer');
  // The account's email isn't on the order, so the order's mobile number confirms it is theirs (links get passed on).
  const confirm = page.getByRole('form', { name: 'Add this order to your account' });
  await expect(confirm.getByLabel('Mobile number on this order')).toBeFocused();
  await confirm.getByLabel('Mobile number on this order').fill('0300 0000001');
  await confirm.getByRole('button', { name: 'Add to my account' }).click();
  await expect(confirm.getByText('That isn’t the number on this order')).toBeVisible();
  await confirm.getByLabel('Mobile number on this order').fill(phone);
  await confirm.getByRole('button', { name: 'Add to my account' }).click();
  await expect(page.getByText(`Order RP-${number} is in your account`)).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/orders/${number}\\?t=[^&]+$`));
  await expect(page.getByRole('heading', { name: 'Save your details for next time?' })).toHaveCount(0);
  const link = page.url();
  await page.goto('/account');
  await expect(page.getByRole('article', { name: `Order RP-${number}` })).toContainText('Atomic Habits');

  // Signed out (another phone, say), the order's page doesn't offer to save an order already in an account.
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page.getByRole('link', { name: 'Track this order' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Save your details for next time?' })).toHaveCount(0);
});

test('a forgotten password is reset from the emailed link, and the old one stops working', async ({
  page,
  request,
}) => {
  await page.goto('/sign-in');
  await createAccount(page, 'reset');
  await expect(page).toHaveURL('/account');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  // The sign-in page has an Email address field too: wait for the new page before typing.
  await expect(page).toHaveURL('/forgot-password');
  await page.getByLabel('Email address').fill(email('reset'));
  await page.getByRole('button', { name: 'Send me a reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  // The email, as Resend would have sent it (e2e/fake-storage.mjs).
  let link = '';
  await expect(async () => {
    const sent = (await (await request.get('http://localhost:54999/emails')).json()) as { to: string; text: string }[];
    link =
      sent
        .filter((m) => m.to === email('reset'))
        .at(-1)
        ?.text.match(/http\S+/)?.[0] ?? '';
    expect(link).not.toBe('');
  }).toPass();
  await page.goto(link);
  await expect(page).toHaveURL(/\/reset-password\?token=/);
  await page.getByLabel('New password', { exact: true }).fill('a brand new password');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByRole('heading', { name: 'Password changed' })).toBeVisible();

  await page.getByRole('link', { name: 'Sign in', exact: true }).last().click();
  await expect(page).toHaveURL('/sign-in');
  await page.getByLabel('Email address').fill(email('reset'));
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('form', { name: 'Sign in' }).getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That email and password don’t match.')).toBeVisible();
  await page.getByLabel('Password').fill('a brand new password');
  await page.getByRole('form', { name: 'Sign in' }).getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/account');
});

test("a customer reviews a book that reached them; staff publish it and reply; the book's reviews show it", async ({
  page,
  browser,
}) => {
  // Bought signed in, and delivered.
  await page.goto('/books/atomic-habits');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.goto('/checkout');
  await page.getByRole('link', { name: 'Sign in', exact: true }).last().click();
  await createAccount(page, 'review', 'E2E account reviewer');
  await expect(page).toHaveURL('/checkout');
  await page.getByLabel('Mobile number').fill(`03${String(run + 7).slice(-9)}`);
  await page.getByLabel('City').selectOption('Lahore');
  await page.getByLabel('Area').fill('Gulberg');
  await page.getByLabel('House, street and block').fill('House 9');
  await page.getByRole('button', { name: /^Place order · Rs/ }).click();
  await expect(page).toHaveURL(/\/orders\/\d+\?t=/);
  const number = /\/orders\/(\d+)/.exec(page.url())![1];
  sql(`UPDATE "Order" SET status = 'COMPLETED', "fulfilmentStatus" = 'DELIVERED' WHERE number = ${number}`);

  // From the order in the account: stars are needed; then sent, it waits to be checked.
  await page.goto('/account');
  await page
    .getByRole('article', { name: `Order RP-${number}` })
    .getByRole('link', { name: 'Write a review of Atomic Habits' })
    .click();
  await expect(page).toHaveURL('/books/atomic-habits/review');
  await page.getByLabel('Title (optional)').fill('Practical');
  await page.getByRole('button', { name: 'Send review' }).click();
  await expect(page.getByText('Choose from 1 to 5 stars')).toBeVisible();
  // The stars are the radios' labels: tapping one chooses it.
  await page.locator('label', { has: page.getByRole('radio', { name: '5 stars' }) }).click();
  await expect(page.getByRole('radio', { name: '5 stars' })).toBeChecked();
  await page.getByLabel('Your review (optional)').fill(`Short chapters, clear examples (${run}).`);
  // The card under the book is written as they type (the field has the same words).
  await expect(page.locator('p').filter({ hasText: `Short chapters, clear examples (${run}).` })).toBeVisible();
  await page.getByRole('button', { name: 'Send review' }).click();
  await expect(page.getByText('Thanks. Your review shows on the book’s page once we’ve checked it.')).toBeVisible();

  // Staff publish it and reply.
  const staff = await browser.newPage();
  await enrolledStaff(staff);
  await staff.goto('/admin/reviews');
  const card = staff.getByRole('article').filter({ hasText: `Short chapters, clear examples (${run}).` });
  await expect(card).toContainText('E2E account reviewer, Lahore');
  // Exactly: "Don’t publish" has the word too.
  await card.getByRole('button', { name: 'Publish', exact: true }).click();
  // Checked, it leaves the list of reviews to check.
  await expect(card).toBeHidden();
  await staff.goto('/admin/reviews?view=published');
  const published = staff.getByRole('article').filter({ hasText: `Short chapters, clear examples (${run}).` });
  await published.getByLabel(/^Reply/).fill('Thank you for reading with us.');
  await published.getByRole('button', { name: 'Save reply' }).click();
  await expect(published.getByRole('status')).toHaveText('Reply saved.');
  await staff.close();

  // On the store: a sort no test has opened yet, so the store's one-minute cache can't hide it.
  await page.goto('/books/atomic-habits/reviews?sort=lowest');
  const review = page.getByRole('article').filter({ hasText: `Short chapters, clear examples (${run}).` });
  await expect(review).toContainText('5 out of 5 stars');
  await expect(review).toContainText('E2E, Lahore');
  await expect(review).toContainText('Verified buyer');
  await expect(review).toContainText('Paperback, English');
  await expect(review).toContainText('Reply from Readers Planet');
  await expect(review).toContainText('Thank you for reading with us.');
  // Phones: one bar at the top, not the store's header and the page's own.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('link', { name: /^Cart/ }).filter({ visible: true })).toHaveCount(1);
  await expect(review).toBeVisible();
  for (const path of ['/books/atomic-habits/reviews?sort=lowest', '/books/atomic-habits']) {
    for (const width of [320, 390, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('a customer asks to hear when a book is back; staff see them once it is, send it and mark them told', async ({
  page,
  browser,
}) => {
  await page.goto('/books/raja-gidh');
  // A guest signs in first, and comes back to the book.
  await page.getByRole('link', { name: 'Notify me when it’s back (sign in first)' }).click();
  await expect(page).toHaveURL('/sign-in?next=%2Fbooks%2Fraja-gidh');
  await createAccount(page, 'alert', 'E2E account watcher');
  await expect(page).toHaveURL('/books/raja-gidh');
  await page.getByRole('button', { name: 'Notify me when it’s back', exact: true }).click();
  await expect(page.getByText('We’ll tell you when it’s back')).toBeVisible();

  await page.goto('/account/wishlist');
  const alerts = page.getByRole('region', { name: 'Alerts' });
  await expect(alerts).toContainText('Raja Gidh, paperback');
  await expect(alerts).toContainText('Out of stock. We’ll tell you when it’s back.');
  // No mobile number on the account: by email.
  await expect(alerts).toContainText('By email');

  // The book's card in a list is the same alert: shown as set, and stopped and set again from there.
  await page.goto('/authors/bano-qudsia');
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Raja Gidh' }) });
  await expect(card.getByText(/^We’ll tell you/)).toBeVisible();
  await card.getByRole('button', { name: /^Stop/ }).click();
  await card.getByRole('button', { name: /^Notify me/ }).click();
  await expect(card.getByText(/^We’ll tell you/)).toBeVisible();

  // Back in stock: staff see them with the email ready, send it, and mark them told.
  sql(`UPDATE "Edition" SET "stockQty" = 3 WHERE "workId" = (SELECT id FROM "Work" WHERE slug = 'raja-gidh')`);
  try {
    const staff = await browser.newPage();
    await enrolledStaff(staff);
    await staff.goto('/admin/alerts');
    const row = staff
      .getByRole('article', { name: 'Raja Gidh' })
      .getByRole('listitem')
      .filter({ hasText: 'E2E account watcher' });
    await expect(row.getByRole('link', { name: /^Send an email/ })).toHaveAttribute(
      'href',
      /^mailto:e2e-account-alert-\d+@example\.test\?subject=Back%20in%20stock%3A%20Raja%20Gidh&body=Hello%20E2E/,
    );
    await row.getByRole('button', { name: /^Mark as told/ }).click();
    await expect(row).toBeHidden();
    await staff.close();
  } finally {
    // Other tests count Raja Gidh as out of stock.
    sql(`UPDATE "Edition" SET "stockQty" = 0 WHERE "workId" = (SELECT id FROM "Work" WHERE slug = 'raja-gidh')`);
  }
  await page.goto('/account/wishlist');
  await expect(page.getByRole('region', { name: 'Alerts' })).toContainText('We told you on');
});
