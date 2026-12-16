import { execFileSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';
import { DATABASE_URL } from './db';
import { totp } from './totp';

export const PASSWORD = 'e2e staff password long';

/** A new staff account for this run, made with the real script (as an owner would). */
export function createStaff(): string {
  const email = `staff-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  execFileSync('pnpm', ['--filter', '@rp/api', 'create-staff', '--email', email, '--name', 'E2E Staff'], {
    cwd: new URL('../../..', import.meta.url),
    env: { ...process.env, DATABASE_URL },
    input: PASSWORD + '\n',
    stdio: 'pipe',
  });
  return email;
}

export async function signInWithPassword(page: Page, email: string) {
  await page.goto('/admin/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** A new staff member, signed in with their authenticator app set up, on the admin's home. */
export async function enrolledStaff(page: Page) {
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
