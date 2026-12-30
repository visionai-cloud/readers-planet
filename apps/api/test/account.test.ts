import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPrismaClient } from '@rp/db';
import type { AccountAddress, AccountOrderSummary, AccountProfile } from '@rp/shared/account';
import type { WorkCard } from '@rp/shared/catalog';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { outboxMailer } from '../src/email';
import { createStaff } from '../src/staff';
import { loadCatalogFixtures } from './catalog-fixtures';
import { browserFor, enrolledStaff, PASSWORD, signedUpCustomer, SITE, type Browser } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const outbox = join(mkdtempSync(join(tmpdir(), 'account-mail-')), 'outbox.jsonl');
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, mailer: outboxMailer(outbox) });
const noMail: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
const slowMail: FastifyInstance = buildApp({
  db,
  logLevel: 'silent',
  auth: TEST_AUTH,
  mailer: { send: () => new Promise(() => {}) },
});
const failingMail: FastifyInstance = buildApp({
  db,
  logLevel: 'silent',
  auth: TEST_AUTH,
  mailer: { send: async () => Promise.reject(new Error('Resend is down')) },
});
afterAll(async () => {
  await Promise.all([app.close(), noMail.close(), slowMail.close(), failingMail.close()]);
  await db.$disconnect();
});

let editions: Awaited<ReturnType<typeof loadCatalogFixtures>>['editions'];
beforeEach(async () => {
  ({ editions } = await loadCatalogFixtures(db));
  for (const a of [app, noMail, slowMail, failingMail]) a.categoryCache.invalidate();
});

const mail = () =>
  existsSync(outbox)
    ? readFileSync(outbox, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as { to: string; text: string })
    : [];

const address = (extra: object = {}) => ({
  label: 'Home',
  recipientName: 'Ayesha Khan',
  phone: '0300 1234567',
  city: 'Lahore',
  area: 'Model Town',
  line1: 'House 1, Street 2',
  landmark: null,
  isDefault: false,
  ...extra,
});

describe('customer sign-in', () => {
  it('creates a customer account that is signed in at once, with its own cookie', async () => {
    const b = await signedUpCustomer(app, 'ayesha@example.test');
    const me = await b('GET', '/api/v1/account');
    expect(me.statusCode).toBe(200);
    expect(me.json<AccountProfile>()).toEqual({
      name: 'Ayesha Khan',
      email: 'ayesha@example.test',
      phone: null,
      wishlistCount: 0,
    });
    expect(me.cookieNames()).toEqual(['rp-account.session_token']);
    expect(me.headers['cache-control']).toBe('no-store');
    const user = await db.user.findUniqueOrThrow({ where: { email: 'ayesha@example.test' } });
    expect(user.role).toBe('CUSTOMER');
  });

  it('never lets a sign-up choose its role', async () => {
    const res = await browserFor(app)('POST', '/api/account/auth/sign-up/email', {
      email: 'sneaky@example.test',
      password: PASSWORD,
      name: 'Sneaky',
      role: 'ADMIN',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'FIELD_NOT_ALLOWED' });
    expect(await db.user.findUnique({ where: { email: 'sneaky@example.test' } })).toBeNull();
  });

  it('refuses a password under 8 characters', async () => {
    const res = await browserFor(app)('POST', '/api/account/auth/sign-up/email', {
      email: 'short@example.test',
      password: '1234567',
      name: 'Short',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'INVALID_SIGN_UP', message: 'Use at least 8 characters' });
  });

  it('checks the name on the server too: an empty or very long one is refused', async () => {
    for (const name of ['', '   ', 'x'.repeat(101)]) {
      const res = await browserFor(app)('POST', '/api/account/auth/sign-up/email', {
        email: `named-${name.length}@example.test`,
        password: PASSWORD,
        name,
      });
      expect(res.statusCode, JSON.stringify(name)).toBe(400);
      expect(await db.user.findUnique({ where: { email: `named-${name.length}@example.test` } })).toBeNull();
    }
  });

  it('counts customers’ wrong passwords apart from staff sign-in, so customers can’t lock staff out', async () => {
    await createStaff(db, { email: 'office@example.test', name: 'Office', password: PASSWORD });
    await signedUpCustomer(app, 'typo@example.test');
    // One address (the shop's network): the customer gets their own limit, staff can still sign in.
    const shared = browserFor(app);
    for (let i = 0; i < 6; i++) {
      await shared('POST', '/api/account/auth/sign-in/email', { email: 'typo@example.test', password: 'wrong one' });
    }
    const limited = await shared('POST', '/api/account/auth/sign-in/email', {
      email: 'typo@example.test',
      password: 'wrong one',
    });
    expect(limited.statusCode).toBe(429);
    const staff = await shared('POST', '/api/auth/sign-in/email', { email: 'office@example.test', password: PASSWORD });
    expect(staff.statusCode).toBe(200);
  });

  it('keeps staff and customers apart: each sign-in refuses the other’s accounts like a wrong password', async () => {
    await createStaff(db, { email: 'staff@example.test', name: 'Staff', password: PASSWORD });
    await signedUpCustomer(app, 'customer@example.test');

    const asStaff = await browserFor(app)('POST', '/api/account/auth/sign-in/email', {
      email: 'staff@example.test',
      password: PASSWORD,
    });
    expect(asStaff.statusCode).toBe(401);
    expect(asStaff.json()).toMatchObject({ code: 'INVALID_EMAIL_OR_PASSWORD' });
    expect(asStaff.cookieNames()).toEqual([]);

    const asCustomer = await browserFor(app)('POST', '/api/auth/sign-in/email', {
      email: 'customer@example.test',
      password: PASSWORD,
    });
    expect(asCustomer.statusCode).toBe(401);
    expect(asCustomer.json()).toMatchObject({ code: 'INVALID_EMAIL_OR_PASSWORD' });

    const ok = await browserFor(app)('POST', '/api/account/auth/sign-in/email', {
      email: 'customer@example.test',
      password: PASSWORD,
    });
    expect(ok.statusCode).toBe(200);
  });

  it('answers the account routes only for a signed-in customer', async () => {
    const routes: [Parameters<Browser>[0], string][] = [
      ['GET', '/api/v1/account'],
      ['GET', '/api/v1/account/orders'],
      ['GET', '/api/v1/account/print-jobs'],
      ['GET', '/api/v1/account/addresses'],
      ['GET', '/api/v1/account/wishlist'],
      ['PUT', '/api/v1/account/wishlist/atomic-habits'],
    ];
    const staff = await enrolledStaff(app, db);
    const customer = await signedUpCustomer(app);
    for (const [method, url] of routes) {
      const anonymous = await browserFor(app)(method, url);
      expect(anonymous.statusCode, `${method} ${url} signed out`).toBe(401);
      expect(anonymous.json()).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } });
      // A staff session is for the admin only.
      expect((await staff(method, url)).statusCode, `${method} ${url} as staff`).toBe(401);
      expect((await customer(method, url)).statusCode, `${method} ${url} as customer`).toBeLessThan(300);
    }
  });

  it('tells the store who is signed in without a 401 for guests, with their wishlist, never for staff', async () => {
    const guest = await browserFor(app)('GET', '/api/v1/session');
    expect(guest.statusCode).toBe(200);
    expect(guest.json()).toEqual({ customer: null, wishlist: [] });
    expect(guest.headers['cache-control']).toBe('no-store');

    const b = await signedUpCustomer(app, 'session@example.test');
    await b('PUT', '/api/v1/account/wishlist/atomic-habits');
    expect((await b('GET', '/api/v1/session')).json()).toEqual({
      customer: { name: 'Ayesha Khan', email: 'session@example.test', phone: null, wishlistCount: 1 },
      wishlist: ['atomic-habits'],
    });

    const staff = await enrolledStaff(app, db);
    expect((await staff('GET', '/api/v1/session')).json()).toEqual({ customer: null, wishlist: [] });
  });

  it('refuses changes sent from another site', async () => {
    const b = await signedUpCustomer(app);
    const res = await b('PUT', '/api/v1/account/wishlist/atomic-habits', undefined, { origin: 'https://evil.example' });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'CROSS_SITE' } });
  });

  it('signs out', async () => {
    const b = await signedUpCustomer(app);
    expect((await b('POST', '/api/account/auth/sign-out', {})).statusCode).toBe(200);
    expect((await b('GET', '/api/v1/account')).statusCode).toBe(401);
  });
});

describe('password reset', () => {
  const resetLink = async (to: string) => {
    await expect.poll(() => mail().some((m) => m.to === to)).toBe(true);
    const url = mail()
      .filter((m) => m.to === to)
      .at(-1)!
      .text.match(/https?:\/\/\S+/)![0];
    return new URL(url);
  };

  it('emails a link that sets a new password and signs every browser out', async () => {
    const before = await signedUpCustomer(app, 'forgetful@example.test');
    const asked = await browserFor(app)('POST', '/api/account/auth/request-password-reset', {
      email: 'forgetful@example.test',
      redirectTo: `${SITE}/reset-password`,
    });
    expect(asked.statusCode).toBe(200);

    // The emailed link goes through the API, which sends the browser to the store's reset page with the token.
    const link = await resetLink('forgetful@example.test');
    expect(link.pathname).toMatch(/^\/api\/account\/auth\/reset-password\//);
    const opened = await browserFor(app)('GET', link.pathname + link.search);
    expect(opened.statusCode).toBe(302);
    const landed = new URL(opened.headers.location as string);
    expect(landed.origin + landed.pathname).toBe(`${SITE}/reset-password`);
    const token = landed.searchParams.get('token')!;

    const reset = await browserFor(app)('POST', '/api/account/auth/reset-password', {
      token,
      newPassword: 'a brand new password',
    });
    expect(reset.statusCode).toBe(200);
    expect((await before('GET', '/api/v1/account')).statusCode).toBe(401);

    const old = await browserFor(app)('POST', '/api/account/auth/sign-in/email', {
      email: 'forgetful@example.test',
      password: PASSWORD,
    });
    expect(old.statusCode).toBe(401);
    const fresh = await browserFor(app)('POST', '/api/account/auth/sign-in/email', {
      email: 'forgetful@example.test',
      password: 'a brand new password',
    });
    expect(fresh.statusCode).toBe(200);
  });

  it('answers at once and the same way whether the email arrives, is slow or fails, so it reveals no accounts', async () => {
    for (const a of [slowMail, failingMail]) {
      await signedUpCustomer(a, `${a === slowMail ? 'slow' : 'failing'}@example.test`);
      const started = Date.now();
      const res = await browserFor(a)('POST', '/api/account/auth/request-password-reset', {
        email: `${a === slowMail ? 'slow' : 'failing'}@example.test`,
        redirectTo: `${SITE}/reset-password`,
      });
      const unknown = await browserFor(a)('POST', '/api/account/auth/request-password-reset', {
        email: 'nobody-here@example.test',
        redirectTo: `${SITE}/reset-password`,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual(unknown.json());
      expect(Date.now() - started).toBeLessThan(3000);
    }
  });

  it('a customer’s reset link doesn’t work through the staff sign-in (which signs no one out)', async () => {
    const customer = await signedUpCustomer(app, 'crossover@example.test');
    await browserFor(app)('POST', '/api/account/auth/request-password-reset', {
      email: 'crossover@example.test',
      redirectTo: `${SITE}/reset-password`,
    });
    const link = await resetLink('crossover@example.test');
    const token = link.pathname.split('/').at(-1)!;
    const staffSide = await browserFor(app)('POST', '/api/auth/reset-password', {
      token,
      newPassword: 'changed through the staff side',
    });
    expect(staffSide.statusCode).toBe(404);
    expect((await customer('GET', '/api/v1/account')).statusCode).toBe(200);
    const old = await browserFor(app)('POST', '/api/account/auth/sign-in/email', {
      email: 'crossover@example.test',
      password: PASSWORD,
    });
    expect(old.statusCode).toBe(200);
  });

  it('sends nothing to a staff address, and answers the same as for any address', async () => {
    await createStaff(db, { email: 'boss@example.test', name: 'Boss', password: PASSWORD });
    const res = await browserFor(app)('POST', '/api/account/auth/request-password-reset', {
      email: 'boss@example.test',
      redirectTo: `${SITE}/reset-password`,
    });
    const unknown = await browserFor(app)('POST', '/api/account/auth/request-password-reset', {
      email: 'nobody@example.test',
      redirectTo: `${SITE}/reset-password`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(unknown.json());
    expect(mail().filter((m) => m.to === 'boss@example.test')).toEqual([]);
  });

  it('is off when no email is configured, so the store can offer help another way', async () => {
    await signedUpCustomer(noMail, 'nomail@example.test');
    const res = await browserFor(noMail)('POST', '/api/account/auth/request-password-reset', {
      email: 'nomail@example.test',
      redirectTo: `${SITE}/reset-password`,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'RESET_PASSWORD_DISABLED' });
  });
});

describe('profile', () => {
  it('saves the name and a mobile number, and refuses a number another account uses', async () => {
    const b = await signedUpCustomer(app);
    const saved = await b('PATCH', '/api/v1/account', { name: 'Ayesha K.', phone: '0300-1234567' });
    expect(saved.statusCode).toBe(200);
    expect(saved.json<AccountProfile>()).toMatchObject({ name: 'Ayesha K.', phone: '+923001234567' });

    const other = await signedUpCustomer(app);
    const taken = await other('PATCH', '/api/v1/account', { name: 'Other', phone: '03001234567' });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({ error: { code: 'PHONE_TAKEN' } });

    const cleared = await b('PATCH', '/api/v1/account', { name: 'Ayesha K.', phone: '' });
    expect(cleared.json<AccountProfile>().phone).toBeNull();
  });
});

describe('addresses', () => {
  const list = async (b: Browser) =>
    (await b('GET', '/api/v1/account/addresses')).json<{ addresses: AccountAddress[] }>().addresses;

  it('makes the first address the default, and a new default replaces the old one', async () => {
    const b = await signedUpCustomer(app);
    const home = (await b('POST', '/api/v1/account/addresses', address())).json<AccountAddress>();
    expect(home).toMatchObject({ label: 'Home', phone: '+923001234567', isDefault: true });
    await b('POST', '/api/v1/account/addresses', address({ label: 'Office', area: 'Gulberg III' }));
    const office = await b('POST', '/api/v1/account/addresses', address({ label: 'Other', isDefault: true }));
    expect(office.statusCode).toBe(201);
    expect((await list(b)).map((a) => [a.label, a.isDefault])).toEqual([
      ['Other', true],
      ['Office', false],
      ['Home', false],
    ]);
  });

  it('edits and removes; removing the default makes the newest left the default', async () => {
    const b = await signedUpCustomer(app);
    const home = (await b('POST', '/api/v1/account/addresses', address())).json<AccountAddress>();
    const office = (await b('POST', '/api/v1/account/addresses', address({ label: 'Office' }))).json<AccountAddress>();
    const edited = await b(
      'PUT',
      `/api/v1/account/addresses/${office.id}`,
      address({ label: 'Office', line1: 'Floor 3' }),
    );
    expect(edited.json<AccountAddress>()).toMatchObject({ line1: 'Floor 3', isDefault: false });
    // Un-ticking default on the default address leaves it the default.
    const still = await b('PUT', `/api/v1/account/addresses/${home.id}`, address({ isDefault: false }));
    expect(still.json<AccountAddress>().isDefault).toBe(true);

    expect((await b('DELETE', `/api/v1/account/addresses/${home.id}`)).statusCode).toBe(204);
    expect((await list(b)).map((a) => [a.label, a.isDefault])).toEqual([['Office', true]]);
  });

  it('makes addresses the default at the same time without an error', async () => {
    const b = await signedUpCustomer(app);
    const ids: string[] = [];
    for (const label of ['Home', 'Office', 'Other']) {
      ids.push((await b('POST', '/api/v1/account/addresses', address({ label }))).json<AccountAddress>().id);
    }
    for (let round = 0; round < 8; round++) {
      const results = await Promise.all([
        b('PUT', `/api/v1/account/addresses/${ids[1]}`, address({ label: 'Office', isDefault: true })),
        b('PUT', `/api/v1/account/addresses/${ids[2]}`, address({ label: 'Other', isDefault: true })),
        b('DELETE', `/api/v1/account/addresses/${ids[0]}`),
      ]);
      expect(results.map((r) => r.statusCode).filter((c) => c >= 300 && c !== 404)).toEqual([]);
      ids[0] = (await b('POST', '/api/v1/account/addresses', address({ label: 'Home' }))).json<AccountAddress>().id;
    }
    const mine = (await b('GET', '/api/v1/account/addresses')).json<{ addresses: AccountAddress[] }>().addresses;
    expect(mine.filter((a) => a.isDefault)).toHaveLength(1);
  });

  it('keeps each customer’s addresses their own', async () => {
    const a = await signedUpCustomer(app);
    const mine = (await a('POST', '/api/v1/account/addresses', address())).json<AccountAddress>();
    const b = await signedUpCustomer(app);
    expect(await list(b)).toEqual([]);
    expect((await b('PUT', `/api/v1/account/addresses/${mine.id}`, address())).statusCode).toBe(404);
    expect((await b('DELETE', `/api/v1/account/addresses/${mine.id}`)).statusCode).toBe(404);
    expect(await list(a)).toHaveLength(1);
  });

  it('saves up to 10, and checks each field', async () => {
    const b = await signedUpCustomer(app);
    for (let i = 0; i < 10; i++) await b('POST', '/api/v1/account/addresses', address());
    const eleventh = await b('POST', '/api/v1/account/addresses', address());
    expect(eleventh.statusCode).toBe(409);
    expect(eleventh.json()).toMatchObject({ error: { code: 'TOO_MANY_ADDRESSES' } });
    const bad = await b('POST', '/api/v1/account/addresses', address({ phone: '123' }));
    expect(bad.statusCode).toBe(400);
  });
});

describe('wishlist', () => {
  const items = async (b: Browser) => (await b('GET', '/api/v1/account/wishlist')).json<{ items: WorkCard[] }>().items;

  it('adds books once each, lists them newest first as cards, and removes them', async () => {
    const b = await signedUpCustomer(app);
    expect((await b('PUT', '/api/v1/account/wishlist/atomic-habits')).statusCode).toBe(204);
    expect((await b('PUT', '/api/v1/account/wishlist/peer-e-kamil')).statusCode).toBe(204);
    expect((await b('PUT', '/api/v1/account/wishlist/atomic-habits')).statusCode).toBe(204);

    const cards = await items(b);
    expect(cards.map((c) => c.slug)).toEqual(['peer-e-kamil', 'atomic-habits']);
    expect(cards[0]!.edition.availability.state).toBe('preorder');
    expect((await b('GET', '/api/v1/account/wishlist/slugs')).json()).toEqual({
      slugs: expect.arrayContaining(['atomic-habits', 'peer-e-kamil']),
    });
    expect((await b('GET', '/api/v1/account')).json<AccountProfile>().wishlistCount).toBe(2);

    expect((await b('DELETE', '/api/v1/account/wishlist/atomic-habits')).statusCode).toBe(204);
    expect((await items(b)).map((c) => c.slug)).toEqual(['peer-e-kamil']);
  });

  it('refuses books shoppers can’t see, and drops one that is hidden later', async () => {
    const b = await signedUpCustomer(app);
    for (const slug of ['inactive-book', 'hidden-only', 'no-live-editions', 'no-such-book']) {
      expect((await b('PUT', `/api/v1/account/wishlist/${slug}`)).statusCode, slug).toBe(404);
    }
    await b('PUT', '/api/v1/account/wishlist/the-thriller');
    await db.work.update({ where: { slug: 'the-thriller' }, data: { isActive: false } });
    expect(await items(b)).toEqual([]);
  });

  it('counts only books shoppers can still see', async () => {
    const b = await signedUpCustomer(app);
    await b('PUT', '/api/v1/account/wishlist/atomic-habits');
    await b('PUT', '/api/v1/account/wishlist/the-thriller');
    await db.work.update({ where: { slug: 'the-thriller' }, data: { isActive: false } });
    expect((await b('GET', '/api/v1/account')).json<AccountProfile>().wishlistCount).toBe(1);
    expect((await b('GET', '/api/v1/session')).json()).toMatchObject({
      customer: { wishlistCount: 1 },
      wishlist: ['atomic-habits'],
    });
  });

  it('takes in the books a guest saved before signing in, once each, only ones shoppers can see', async () => {
    const b = await signedUpCustomer(app);
    await b('PUT', '/api/v1/account/wishlist/atomic-habits');
    const res = await b('POST', '/api/v1/account/wishlist/merge', {
      slugs: ['peer-e-kamil', 'atomic-habits', 'inactive-book', 'no-such-book'],
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ added: 1 });
    expect((await items(b)).map((c) => c.slug).sort()).toEqual(['atomic-habits', 'peer-e-kamil']);
    expect((await browserFor(app)('POST', '/api/v1/account/wishlist/merge', { slugs: [] })).statusCode).toBe(401);
    // A staff session is for the admin only: it has no customer wishlist to merge into.
    const staff = await enrolledStaff(app, db);
    expect((await staff('POST', '/api/v1/account/wishlist/merge', { slugs: ['atomic-habits'] })).statusCode).toBe(401);
    const tooMany = Array.from({ length: 51 }, (_, i) => `book-${i}`);
    expect((await b('POST', '/api/v1/account/wishlist/merge', { slugs: tooMany })).statusCode).toBe(400);
  });

  it('keeps the guest’s order, newest first, when taking their books in', async () => {
    const b = await signedUpCustomer(app);
    await b('POST', '/api/v1/account/wishlist/merge', { slugs: ['the-thriller', 'peer-e-kamil', 'atomic-habits'] });
    expect((await items(b)).map((c) => c.slug)).toEqual(['the-thriller', 'peer-e-kamil', 'atomic-habits']);
  });

  it('keeps each customer’s wishlist their own', async () => {
    const a = await signedUpCustomer(app);
    await a('PUT', '/api/v1/account/wishlist/atomic-habits');
    const b = await signedUpCustomer(app);
    expect(await items(b)).toEqual([]);
  });
});

describe('orders', () => {
  beforeEach(async () => {
    await db.edition.update({ where: { id: editions.e1.id }, data: { stockQty: 10, weightGrams: 300 } });
    await db.shippingZone.create({
      data: { name: 'Everywhere', cities: [], firstKgPaisa: 20_000, extraKgPaisa: 5_000, etaMinDays: 2, etaMaxDays: 4 },
    });
  });
  const order = (b: Browser, phone = '03001234567') =>
    b('POST', '/api/v1/orders', {
      checkoutId: crypto.randomUUID(),
      items: [{ editionId: editions.e1.id, quantity: 1 }],
      customerName: 'Ayesha Khan',
      phone,
      city: 'Lahore',
      area: 'Model Town',
      line1: 'House 1',
      paymentMethod: 'COD',
    });

  const claimFor =
    (placed: { number: number; token: string }) =>
    (who: Browser, extra: object = {}) =>
      who('POST', '/api/v1/account/orders/claim', { number: placed.number, token: placed.token, ...extra });

  it('takes a guest order into the account once the mobile number on it is confirmed, and only that account', async () => {
    const placed = (await order(browserFor(app))).json<{ number: number; token: string }>();
    const claim = claimFor(placed);
    const b = await signedUpCustomer(app);
    const owner = () => db.order.findUniqueOrThrow({ where: { number: placed.number }, select: { userId: true } });

    expect((await claim(browserFor(app))).statusCode).toBe(401);
    expect((await claim(await enrolledStaff(app, db))).statusCode).toBe(401);
    expect((await b('POST', '/api/v1/account/orders/claim', { ...placed, token: 'x'.repeat(32) })).statusCode).toBe(
      404,
    );
    // The link alone isn't enough: it may have been passed on.
    const ask = await claim(b);
    expect(ask.statusCode).toBe(403);
    expect(ask.json()).toMatchObject({ error: { code: 'CONFIRM_PHONE' } });
    const wrong = await claim(b, { phone: '0300 7654321' });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error.issues).toEqual([{ path: 'body.phone', message: 'That isn’t the number on this order' }]);
    expect((await owner()).userId).toBeNull();

    const res = await claim(b, { phone: '0300-123 4567' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ number: placed.number });
    expect((await b('GET', '/api/v1/account/orders')).json<{ orders: AccountOrderSummary[] }>().orders).toHaveLength(1);
    // Again: already theirs, nothing to confirm. Someone else, even with the number: refused, the order stays put.
    expect((await claim(b)).statusCode).toBe(200);
    const taken = await claim(await signedUpCustomer(app), { phone: '03001234567' });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({ error: { code: 'ORDER_IN_ANOTHER_ACCOUNT' } });
  });

  it('needs no number when the account’s email is the one given at checkout', async () => {
    const guest = browserFor(app);
    const placed = (
      await guest('POST', '/api/v1/orders', {
        checkoutId: crypto.randomUUID(),
        items: [{ editionId: editions.e1.id, quantity: 1 }],
        customerName: 'Ayesha Khan',
        phone: '03001234567',
        email: 'Ayesha.Claims@Example.test',
        city: 'Lahore',
        area: 'Model Town',
        line1: 'House 1',
        paymentMethod: 'COD',
      })
    ).json<{ number: number; token: string }>();
    expect((await claimFor(placed)(await signedUpCustomer(app, 'ayesha.claims@example.test'))).statusCode).toBe(200);
  });

  it('stops guessing the number after five wrong tries', async () => {
    const claim = claimFor((await order(browserFor(app))).json());
    const b = await signedUpCustomer(app);
    for (let i = 0; i < 5; i++) expect((await claim(b, { phone: `0300 765432${i}` })).statusCode).toBe(400);
    const limited = await claim(b, { phone: '0300 1234567' });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ error: { code: 'TOO_MANY_ATTEMPTS' } });
  });

  it('says on the order page whether the order is in an account already', async () => {
    const placed = (await order(browserFor(app))).json<{ number: number; token: string }>();
    const page = () =>
      browserFor(app)('GET', `/api/v1/orders/${placed.number}?token=${encodeURIComponent(placed.token)}`);
    expect((await page()).json().inAccount).toBe(false);
    await claimFor(placed)(await signedUpCustomer(app), { phone: '03001234567' });
    expect((await page()).json().inAccount).toBe(true);
  });

  it('lists a signed-in customer’s orders, each with the link to its own page', async () => {
    const b = await signedUpCustomer(app);
    const placed = await order(b);
    expect(placed.statusCode).toBe(201);
    await order(browserFor(app)); // a guest order with the same phone isn't theirs

    const { orders } = (await b('GET', '/api/v1/account/orders')).json<{ orders: AccountOrderSummary[] }>();
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      number: placed.json<{ number: number }>().number,
      token: placed.json<{ token: string }>().token,
      status: 'PENDING_CONFIRMATION',
      fulfilmentStatus: 'UNFULFILLED',
      paymentMethod: 'COD',
      items: [{ title: 'Atomic Habits', titleUr: null, quantity: 1, editionId: editions.e1.id, coverPath: null }],
    });
    const page = await browserFor(app)('GET', `/api/v1/orders/${orders[0]!.number}?token=${orders[0]!.token}`);
    expect(page.statusCode).toBe(200);

    const other = await signedUpCustomer(app);
    expect((await other('GET', '/api/v1/account/orders')).json()).toEqual({ orders: [] });
  });
});
