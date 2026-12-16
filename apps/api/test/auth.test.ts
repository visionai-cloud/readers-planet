import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { createStaff, createUserWithPassword } from '../src/staff';
import { TEST_AUTH } from './test-env';
import { secretOf, totp } from './totp';

const SITE = 'http://localhost:3000';
const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
// A state-changing admin route, to check the cross-site rule (the catalog editor adds real ones).
app.register(
  async (scope) => {
    scope.addHook('onRequest', scope.requireStaff);
    scope.post('/_test/change', async () => ({ changed: true }));
  },
  { prefix: '/api/v1/admin' },
);
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});
beforeEach(() => resetTables(db));

const PASSWORD = 'correct horse battery staple';
let clients = 0;

/** A browser: keeps cookies, sends the site's Origin, and has its own address (so rate limits don't spill over). */
function browser() {
  const ip = `10.1.0.${++clients}`;
  const jar = new Map<string, string>();
  return async (method: 'GET' | 'POST', url: string, payload?: object, headers: Record<string, string> = {}) => {
    const res = await app.inject({
      method,
      url,
      ...(payload ? { payload } : {}),
      remoteAddress: ip,
      headers: { origin: SITE, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
    });
    for (const line of [res.headers['set-cookie'] ?? []].flat()) {
      const [pair] = line.split(';');
      const [name, ...value] = pair!.split('=');
      if (/max-age=0/i.test(line) || value.join('=') === '') jar.delete(name!);
      else jar.set(name!, value.join('='));
    }
    return Object.assign(res, { cookieNames: () => [...jar.keys()] });
  };
}

const signIn = (b: ReturnType<typeof browser>, email = 'staff@example.test', password = PASSWORD) =>
  b('POST', '/api/auth/sign-in/email', { email, password });
const me = (b: ReturnType<typeof browser>) => b('GET', '/api/v1/admin/me');

/** Signs in and sets up the authenticator app, as a new staff member does once. Returns the secret and backup codes. */
async function enrol(b: ReturnType<typeof browser>) {
  await signIn(b);
  const enabled = await b('POST', '/api/auth/two-factor/enable', { password: PASSWORD });
  expect(enabled.statusCode).toBe(200);
  const { totpURI, backupCodes } = enabled.json() as { totpURI: string; backupCodes: string[] };
  const secret = secretOf(totpURI);
  expect((await b('POST', '/api/auth/two-factor/verify-totp', { code: totp(secret) })).statusCode).toBe(200);
  return { secret, backupCodes };
}

describe('staff accounts', () => {
  it('are created by the script with an admin role and a hashed password, once per email', async () => {
    const staff = await createStaff(db, { email: 'Staff@Example.test', name: 'Ayesha', password: PASSWORD });
    const user = await db.user.findUniqueOrThrow({ where: { id: staff.id }, include: { accounts: true } });
    expect(user).toMatchObject({
      email: 'staff@example.test',
      role: 'ADMIN',
      emailVerified: true,
      twoFactorEnabled: false,
    });
    expect(user.accounts).toHaveLength(1);
    expect(user.accounts[0]).toMatchObject({ providerId: 'credential', accountId: user.id });
    expect(user.accounts[0]!.password).not.toContain(PASSWORD);
    await expect(createStaff(db, { email: 'staff@example.test', name: 'Again', password: PASSWORD })).rejects.toThrow(
      /already/,
    );
  });

  it('say "already exists" when two runs for the same email race, not a raw database error', async () => {
    const results = await Promise.allSettled([
      createStaff(db, { email: 'race@example.test', name: 'One', password: PASSWORD }),
      createStaff(db, { email: 'race@example.test', name: 'Two', password: PASSWORD }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(String(failed.reason)).toMatch(/already exists/);
  });

  it('need a long password', async () => {
    await expect(createStaff(db, { email: 'a@example.test', name: 'A', password: 'short' })).rejects.toThrow(/12/);
  });
});

describe('sign-in', () => {
  beforeEach(() => createStaff(db, { email: 'staff@example.test', name: 'Ayesha', password: PASSWORD }));

  it('has no public sign-up: accounts come from the script only', async () => {
    const b = browser();
    const res = await b('POST', '/api/auth/sign-up/email', {
      email: 'new@example.test',
      password: PASSWORD,
      name: 'New',
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(await db.user.count({ where: { email: 'new@example.test' } })).toBe(0);
  });

  it('refuses a wrong password', async () => {
    const res = await signIn(browser(), 'staff@example.test', 'not the password at all');
    expect(res.statusCode).toBe(401);
  });

  it('lets a new staff member in only to set up their authenticator app, then into the admin', async () => {
    const b = browser();
    expect((await signIn(b)).statusCode).toBe(200);
    const before = await me(b);
    expect(before.statusCode).toBe(403);
    expect(before.json()).toMatchObject({ error: { code: 'TWO_FACTOR_REQUIRED' } });

    await enrol(b);
    const after = await me(b);
    expect(after.statusCode).toBe(200);
    expect(after.json()).toMatchObject({ email: 'staff@example.test', name: 'Ayesha' });
    expect(after.headers['cache-control']).toBe('no-store');
  });

  it('asks for the app code after the password, and only then signs in', async () => {
    const { secret } = await enrol(browser());
    const b = browser();
    const first = await signIn(b);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ twoFactorRedirect: true });
    expect((await me(b)).statusCode).toBe(401);

    // The next 30-second step: authenticator codes are accepted one step either side.
    const res = await b('POST', '/api/auth/two-factor/verify-totp', { code: totp(secret, Date.now() + 30_000) });
    expect(res.statusCode).toBe(200);
    expect((await me(b)).statusCode).toBe(200);
  });

  it('refuses a wrong app code', async () => {
    await enrol(browser());
    const b = browser();
    await signIn(b);
    const res = await b('POST', '/api/auth/two-factor/verify-totp', { code: '000000' });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect((await me(b)).statusCode).toBe(401);
  });

  it('accepts each backup code once, for a lost phone', async () => {
    const { backupCodes } = await enrol(browser());
    const code = backupCodes[0]!;
    const b = browser();
    await signIn(b);
    expect((await b('POST', '/api/auth/two-factor/verify-backup-code', { code })).statusCode).toBe(200);
    expect((await me(b)).statusCode).toBe(200);

    const again = browser();
    await signIn(again);
    expect(
      (await again('POST', '/api/auth/two-factor/verify-backup-code', { code })).statusCode,
    ).toBeGreaterThanOrEqual(400);
  });

  it('signs out', async () => {
    const b = browser();
    await enrol(b);
    expect((await b('POST', '/api/auth/sign-out', {})).statusCode).toBe(200);
    expect((await me(b)).statusCode).toBe(401);
  });

  it('slows down password guessing from one address', async () => {
    const b = browser();
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await signIn(b, 'staff@example.test', `wrong guess ${i}`)).statusCode);
    expect(codes).toContain(429);
  });

  it('sets the session cookie httpOnly and SameSite=Lax', async () => {
    const res = await signIn(browser());
    const cookie = [res.headers['set-cookie']].flat().find((c) => c?.startsWith('rp.session_token='));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });
});

describe('admin routes', () => {
  it('need a session', async () => {
    const res = await me(browser());
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
  });

  it('are staff only: a customer account is refused', async () => {
    await createUserWithPassword(db, {
      email: 'shopper@example.test',
      name: 'Shopper',
      password: PASSWORD,
      role: 'CUSTOMER',
    });
    const b = browser();
    await signIn(b, 'shopper@example.test');
    const res = await me(b);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'FORBIDDEN' } });
  });

  it('refuse changes sent from another site, even with a valid session', async () => {
    await createStaff(db, { email: 'staff@example.test', name: 'Ayesha', password: PASSWORD });
    const b = browser();
    await enrol(b);
    expect((await b('POST', '/api/v1/admin/_test/change')).statusCode).toBe(200);
    const res = await b('POST', '/api/v1/admin/_test/change', undefined, { origin: 'https://evil.example' });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'CROSS_SITE' } });
  });
});

describe('sessions that never passed the authenticator step', () => {
  beforeEach(() => createStaff(db, { email: 'staff@example.test', name: 'Ayesha', password: PASSWORD }));

  it('stay locked out after the account sets up its app (a password-only session from before)', async () => {
    const intruder = browser();
    expect((await signIn(intruder)).statusCode).toBe(200); // before enrolment, the password alone opens a session
    await enrol(browser()); // the real staff member sets up the app elsewhere
    const res = await me(intruder);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'SIGN_IN_AGAIN' } });
  });

  it('include "trust this device" sign-ins, which skip the code', async () => {
    const { secret } = await enrol(browser());
    const b = browser();
    await signIn(b);
    const verified = await b('POST', '/api/auth/two-factor/verify-totp', {
      code: totp(secret, Date.now() + 30_000),
      trustDevice: true,
    });
    expect(verified.statusCode).toBe(200);
    expect((await me(b)).statusCode).toBe(200);
    await b('POST', '/api/auth/sign-out', {});

    // The trusted-device cookie skips the code at sign-in, but that session never passed the authenticator step.
    const again = await signIn(b);
    expect(again.json()).not.toHaveProperty('twoFactorRedirect');
    expect((await me(b)).statusCode).toBe(403);
  });
});

describe('the admin gate', () => {
  beforeEach(() => createStaff(db, { email: 'staff@example.test', name: 'Ayesha', password: PASSWORD }));

  it('passes on the renewed session cookie, so a working staff member is not signed out at 12 hours', async () => {
    const b = browser();
    await enrol(b);
    // An hour (updateAge) and a minute into the session: Better Auth renews it on the next check.
    const expiresAt = new Date(Date.now() + (12 * 60 - 61) * 60_000);
    await db.session.updateMany({ data: { expiresAt } });
    const res = await me(b);
    expect(res.statusCode).toBe(200);
    expect([res.headers['set-cookie']].flat().some((c) => c?.startsWith('rp.session_token='))).toBe(true);
  });

  it('answers in the documented order: no session is 401 even for a cross-site change', async () => {
    const res = await browser()('POST', '/api/v1/admin/_test/change', undefined, { origin: 'https://evil.example' });
    expect(res.statusCode).toBe(401);
  });
});

describe('the sign-in endpoints', () => {
  it('pass the request body through as sent: an empty JSON body gets Better Auth’s answer, not a parse error', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { origin: SITE, 'content-type': 'application/json' },
      remoteAddress: '10.9.0.1',
    });
    expect(res.statusCode).not.toBe(500);
    // Better Auth answers `{ success }` or `{ code, message }`; Fastify's own parser would answer `{ error: … }`.
    expect(res.json()).not.toHaveProperty('error');
  });
});
