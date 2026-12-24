import { expect, test } from './fixtures';
import { sql } from './db';
import { createStaff, enrolledStaff, PASSWORD, signInWithPassword } from './staff';
import { totp } from './totp';

// Staff sign-in, end to end against the real API. Desktop only: the sign-in screens are the same at both sizes, and
// each test signs in from its own address (fixtures.ts), so the sign-in limit never spills between tests.
test.skip(({ isMobile }) => isMobile, 'Desktop only');

test('visitors are sent to sign-in, and the admin stays out of search engines', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/sign-in?next=%2Fadmin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Staff sign-in');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
});

test('a wrong password is refused with a message', async ({ page }) => {
  const email = createStaff();
  await page.goto('/admin/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('not the right password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Scoped to the form: Next.js has its own hidden role="alert" (the route announcer).
  await expect(page.locator('form').getByRole('alert')).toHaveText('That email and password don’t match. Try again.');
  await expect(page).toHaveURL('/admin/sign-in');
});

test('a new staff member sets up the app, then signs in with password and code', async ({ page }) => {
  const email = createStaff();

  // First sign-in: the password alone leads only to setting up the app.
  await signInWithPassword(page, email);
  await expect(page).toHaveURL('/admin/two-factor?next=%2Fadmin');
  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/two-factor?next=%2Fadmin');

  await page.getByLabel('Your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Start set-up' }).click();
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
  const key = (await page.getByTestId('setup-key').textContent())!.replace(/\s/g, '');
  await page.getByLabel('Code from your authenticator app').fill(totp(key));
  await page.getByRole('button', { name: 'Turn on' }).click();

  await expect(page.getByRole('status')).toHaveText('Your authenticator app is set up.');
  await expect(page.getByRole('list', { name: 'Backup codes' }).getByRole('listitem')).toHaveCount(10);
  await page.getByRole('button', { name: 'I’ve saved them, continue' }).click();
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Good (morning|afternoon|evening), E2E$/);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/admin/sign-in');
  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/sign-in?next=%2Fadmin');

  // From now on: password, then the code (the next 30-second step, as the app would show soon after).
  await signInWithPassword(page, email);
  const code = page.getByLabel('Code from your authenticator app');
  await expect(code).toBeFocused();
  await code.fill(totp(key, Date.now() + 30_000));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Good (morning|afternoon|evening), E2E$/);
});

/** A staff member who has set up the app, signed in at /admin. Returns their email and authenticator key. */
test('a link into the admin returns to that page after signing in', async ({ page }) => {
  const { email, key } = await enrolledStaff(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/admin/sign-in');

  await page.goto('/admin?tab=orders');
  await expect(page).toHaveURL('/admin/sign-in?next=%2Fadmin%3Ftab%3Dorders');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Code from your authenticator app').fill(totp(key, Date.now() + 30_000));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL('/admin?tab=orders');
});

test('in-app navigation is checked too, not only full page loads', async ({ page }) => {
  // The request Next.js makes when moving between admin pages without a reload.
  const res = await page.request.get('/admin', { headers: { rsc: '1' }, maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()['location']).toMatch(/^\/admin\/sign-in\?next=/);
});

test('the renewed session cookie reaches the browser when an admin page loads', async ({ page }) => {
  const { email } = await enrolledStaff(page);
  // An hour and a minute into the session: Better Auth renews it on the next check.
  sql(
    `UPDATE "Session" SET "expiresAt" = now() + interval '10 hours 59 minutes' WHERE "userId" = (SELECT id FROM "User" WHERE email = '${email}');`,
  );
  const res = await page.goto('/admin');
  expect((await res!.headerValues('set-cookie')).some((c) => c.startsWith('rp.session_token='))).toBe(true);
});

test('a sign-out that fails says so, and leaves the button usable', async ({ page }) => {
  await enrolledStaff(page);
  await page.route('**/api/auth/sign-out', (route) => route.fulfill({ status: 503, body: '' }));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'sign' })).toHaveText(/didn’t sign you out/);
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeEnabled();
});

test('set-up explains a mistyped password, and says when copying the backup codes failed', async ({ page }) => {
  // A browser that refuses clipboard access (an http address, or permission denied).
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('denied')) },
    });
  });
  const email = createStaff();
  await signInWithPassword(page, email);
  await page.getByLabel('Your password').fill('not my password at all');
  await page.getByRole('button', { name: 'Start set-up' }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText('That password isn’t right. Type it again.');

  await page.getByLabel('Your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Start set-up' }).click();
  const key = (await page.getByTestId('setup-key').textContent())!.replace(/\s/g, '');
  await page.getByLabel('Code from your authenticator app').fill(totp(key));
  await page.getByRole('button', { name: 'Turn on' }).click();
  await page.getByRole('button', { name: 'Copy codes' }).click();
  await expect(page.getByText(/Couldn’t copy/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copied' })).toHaveCount(0);
});

test('every admin path is checked, including ones that only start like the sign-in page', async ({ page }) => {
  const res = await page.request.get('/admin/sign-ins', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()['location']).toMatch(/^\/admin\/sign-in\?next=%2Fadmin%2Fsign-ins/);
});

test('a backup code signs in once the phone is lost', async ({ page }) => {
  const { email, backupCodes } = await enrolledStaff(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  // Signed out first: opening the sign-in page sooner can cancel the sign-out, and a signed-in visit is sent to /admin.
  await expect(page).toHaveURL('/admin/sign-in');
  await signInWithPassword(page, email);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(backupCodes[0]!);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL('/admin');
});

test('a session that never entered a code is asked to sign in again', async ({ browser }) => {
  // One browser opens a session with the password before the app is set up; the owner then sets it up elsewhere.
  const early = await browser.newPage();
  const email = createStaff();
  await signInWithPassword(early, email);
  await expect(early).toHaveURL(/\/admin\/two-factor/);

  const owner = await browser.newPage();
  await signInWithPassword(owner, email);
  await owner.getByLabel('Your password').fill(PASSWORD);
  await owner.getByRole('button', { name: 'Start set-up' }).click();
  const key = (await owner.getByTestId('setup-key').textContent())!.replace(/\s/g, '');
  await owner.getByLabel('Code from your authenticator app').fill(totp(key));
  await owner.getByRole('button', { name: 'Turn on' }).click();
  await expect(owner.getByRole('status').first()).toHaveText('Your authenticator app is set up.');

  await early.goto('/admin');
  await expect(early).toHaveURL('/admin/sign-in?again=1&next=%2Fadmin');
  await expect(early.getByText('For your security, sign in again with your authenticator app code.')).toBeVisible();
});

test('a customer account can’t sign in to the admin: refused like a wrong password', async ({ page }) => {
  const email = createStaff();
  sql(`UPDATE "User" SET role = 'CUSTOMER' WHERE email = '${email}';`);
  await signInWithPassword(page, email);
  await expect(page.locator('form').getByRole('alert')).toHaveText('That email and password don’t match. Try again.');
  await expect(page).toHaveURL('/admin/sign-in');
});

test('a staff member whose account stops being staff sees that the admin is for staff', async ({ page }) => {
  const { email } = await enrolledStaff(page);
  sql(`UPDATE "User" SET role = 'CUSTOMER' WHERE email = '${email}';`);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This area is for staff');
});

test('a code pasted with the space some apps show still works', async ({ page }) => {
  const { email, key } = await enrolledStaff(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signInWithPassword(page, email);
  const code = totp(key, Date.now() + 30_000);
  await page.getByLabel('Code from your authenticator app').fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL('/admin');
});

test('reports show the period’s figures against the period before, and change period', async ({ page }) => {
  await enrolledStaff(page);
  await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Reports' }).click();
  await expect(page).toHaveURL('/admin/reports');
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  const figures = page.getByRole('list', { name: 'Figures' }).getByRole('listitem');
  await expect(figures).toHaveCount(4);
  await expect(figures.nth(0)).toContainText('Sales');
  await expect(figures.nth(3)).toContainText('Returned to origin');
  for (const name of [
    'Cash-on-delivery orders: from placed to paid',
    'How customers pay',
    'Returned to origin by city',
    'Top books',
  ]) {
    await expect(page.getByRole('region', { name })).toBeVisible();
  }

  const period = page.getByRole('navigation', { name: 'Period' });
  await expect(period.getByRole('link', { name: 'Last 30 days' })).toHaveAttribute('aria-current', 'page');
  await period.getByRole('link', { name: 'This month' }).click();
  await expect(page).toHaveURL('/admin/reports?period=month');
  await expect(period.getByRole('link', { name: 'This month' })).toHaveAttribute('aria-current', 'page');
  // This month runs from its 1st.
  await expect(page.getByText(/^1(–\d+)? \w{3} \d{4}, compared with /)).toBeVisible();
});
