import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { totp } from './totp';

// Staff sign-in, end to end against the real API. Desktop only: sign-in is limited to 5 attempts a minute per address,
// and both viewports here share one (the counters are cleared before each test, below).
test.skip(({ isMobile }) => isMobile, 'Desktop only (shared sign-in rate limit)');

const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://rp:rp@localhost:56432/readers_planet';
const PASSWORD = 'e2e staff password long';

/** A new staff account for this run, made with the real script (as an owner would). */
function createStaff(): string {
  const email = `staff-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  execFileSync('pnpm', ['--filter', '@rp/api', 'create-staff', '--email', email, '--name', 'E2E Staff'], {
    cwd: new URL('../../..', import.meta.url),
    env: { ...process.env, DATABASE_URL },
    input: PASSWORD + '\n',
    stdio: 'pipe',
  });
  return email;
}

/**
 * Sign-in is limited to 5 attempts a minute per address, and every test here signs in from the same one; a rerun or a
 * CI retry within the minute would be refused. Clear the counters first (the API's own tests cover the limit itself).
 */
test.beforeEach(() => {
  execFileSync('pnpm', ['--filter', '@rp/db', 'exec', 'prisma', 'db', 'execute', '--stdin'], {
    cwd: new URL('../../..', import.meta.url),
    env: { ...process.env, DIRECT_URL: DATABASE_URL, DATABASE_URL },
    input: 'DELETE FROM "RateLimit";',
    stdio: 'pipe',
  });
});

async function signInWithPassword(page: Page, email: string) {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome, E2E Staff');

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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome, E2E Staff');
});

/** A staff member who has set up the app, signed in at /admin. Returns their email and authenticator key. */
async function enrolledStaff(page: Page) {
  const email = createStaff();
  await signInWithPassword(page, email);
  await page.getByLabel('Your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Start set-up' }).click();
  const key = (await page.getByTestId('setup-key').textContent())!.replace(/\s/g, '');
  await page.getByLabel('Code from your authenticator app').fill(totp(key));
  await page.getByRole('button', { name: 'Turn on' }).click();
  const codes = page.getByRole('list', { name: 'Backup codes' }).getByRole('listitem');
  await expect(codes).toHaveCount(10);
  const backupCodes = await codes.allTextContents();
  await page.getByRole('button', { name: 'I’ve saved them, continue' }).click();
  await expect(page).toHaveURL('/admin');
  return { email, key, backupCodes };
}

/** Runs SQL against the e2e database (test set-up only). */
const sql = (statement: string) =>
  execFileSync('pnpm', ['--filter', '@rp/db', 'exec', 'prisma', 'db', 'execute', '--stdin'], {
    cwd: new URL('../../..', import.meta.url),
    env: { ...process.env, DIRECT_URL: DATABASE_URL, DATABASE_URL },
    input: statement,
    stdio: 'pipe',
  });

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
  execFileSync('pnpm', ['--filter', '@rp/db', 'exec', 'prisma', 'db', 'execute', '--stdin'], {
    cwd: new URL('../../..', import.meta.url),
    env: { ...process.env, DIRECT_URL: DATABASE_URL, DATABASE_URL },
    input: `UPDATE "Session" SET "expiresAt" = now() + interval '10 hours 59 minutes' WHERE "userId" = (SELECT id FROM "User" WHERE email = '${email}');`,
    stdio: 'pipe',
  });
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

test('a customer account sees that the admin is for staff', async ({ page }) => {
  const email = createStaff();
  sql(`UPDATE "User" SET role = 'CUSTOMER' WHERE email = '${email}';`);
  await signInWithPassword(page, email);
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
