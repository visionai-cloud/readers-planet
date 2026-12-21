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
afterAll(async () => {
  await Promise.all([app.close(), noMail.close()]);
  await db.$disconnect();
});

let editions: Awaited<ReturnType<typeof loadCatalogFixtures>>['editions'];
beforeEach(async () => {
  ({ editions } = await loadCatalogFixtures(db));
  app.categoryCache.invalidate();
  noMail.categoryCache.invalidate();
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
    expect(res.json()).toMatchObject({ code: 'PASSWORD_TOO_SHORT' });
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
  const resetLink = (to: string) => {
    const sent = mail().filter((m) => m.to === to);
    const url = sent.at(-1)?.text.match(/https?:\/\/\S+/)?.[0];
    if (!url) throw new Error(`No reset email to ${to}`);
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
    const link = resetLink('forgetful@example.test');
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
      items: [{ title: 'Atomic Habits', quantity: 1, editionId: editions.e1.id, coverPath: null }],
    });
    const page = await browserFor(app)('GET', `/api/v1/orders/${orders[0]!.number}?token=${orders[0]!.token}`);
    expect(page.statusCode).toBe(200);

    const other = await signedUpCustomer(app);
    expect((await other('GET', '/api/v1/account/orders')).json()).toEqual({ orders: [] });
  });
});
