import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AdminCustomerList } from '@rp/shared/admin-customers';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const URL = '/api/v1/admin/customers';
let staff: Browser;

beforeEach(async () => {
  await resetTables(db);
  staff = await enrolledStaff(app, db, 'ayesha@example.test');
  await db.user.update({ where: { email: 'ayesha@example.test' }, data: { name: 'Ayesha' } });
});

/** An order as it stands after its journey: only the fields the customers list reads matter here. */
const order = (o: {
  phone: string;
  name?: string;
  city?: string;
  email?: string;
  userId?: string;
  total?: number;
  outcome?: 'DELIVERED' | 'RETURNED_TO_ORIGIN' | 'CANCELLED';
  placedAt: string;
}) =>
  db.order.create({
    data: {
      customerName: o.name ?? 'Hamza Ali',
      phone: o.phone,
      email: o.email,
      userId: o.userId,
      shipCity: o.city ?? 'Lahore',
      shipArea: 'Gulberg III',
      shipLine1: 'House 12',
      paymentMethod: 'COD',
      subtotalPaisa: (o.total ?? 100_000) - 15_000,
      shippingPaisa: 15_000,
      totalPaisa: o.total ?? 100_000,
      placedAt: new Date(o.placedAt),
      ...(o.outcome === 'CANCELLED'
        ? { status: 'CANCELLED' as const }
        : o.outcome === 'RETURNED_TO_ORIGIN'
          ? // A parcel that came back closes its order (admin-orders.ts returnOrder).
            { status: 'CANCELLED' as const, fulfilmentStatus: o.outcome }
          : o.outcome
            ? { status: 'COMPLETED' as const, fulfilmentStatus: o.outcome }
            : {}),
    },
  });

const list = async (query = '') => {
  const res = await staff('GET', `${URL}${query}`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as AdminCustomerList;
};

describe('customers', () => {
  it('is for staff only', async () => {
    expect((await browserFor(app)('GET', URL)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('GET', URL)).statusCode).toBe(401);
    expect((await browserFor(app)('GET', `${URL}/export`)).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('GET', `${URL}/export`)).statusCode).toBe(401);
    expect((await staff('GET', `${URL}?sort=name`)).statusCode).toBe(400);
  });

  it('groups orders by phone number: name and city from the latest, spend from the delivered ones', async () => {
    const account = await db.user.create({ data: { email: 'hamza@example.test', name: 'Hamza Ali' } });
    await order({
      phone: '+923001110001',
      name: 'Hamza',
      city: 'Karachi',
      placedAt: '2026-11-01T10:00:00Z',
      outcome: 'DELIVERED',
      total: 250_000,
    });
    await order({
      phone: '+923001110001',
      name: 'Hamza Ali',
      placedAt: '2026-12-10T10:00:00Z',
      outcome: 'DELIVERED',
      total: 120_000,
      email: 'hamza@example.test',
      userId: account.id,
    });
    await order({ phone: '+923001110001', placedAt: '2026-12-12T10:00:00Z', outcome: 'RETURNED_TO_ORIGIN' });
    await order({ phone: '+923001110001', placedAt: '2026-12-14T10:00:00Z', outcome: 'CANCELLED' });
    await order({ phone: '+923002220002', name: 'Sana Iqbal', city: 'Multan', placedAt: '2026-12-15T10:00:00Z' });

    const { items, total, summary } = await list();
    expect(total).toBe(2);
    expect(summary).toEqual({ customers: 2, withAccount: 1, refused: 1, prepayOnly: 0 });
    // Latest order first.
    expect(items.map((c) => c.name)).toEqual(['Sana Iqbal', 'Hamza Ali']);
    expect(items[1]).toEqual({
      phone: '+923001110001',
      name: 'Hamza Ali',
      city: 'Lahore',
      email: 'hamza@example.test',
      account: true,
      orders: 4,
      delivered: 2,
      refused: 1,
      cancelled: 1,
      spentPaisa: 370_000,
      firstOrderAt: '2026-11-01T10:00:00.000Z',
      lastOrderAt: '2026-12-14T10:00:00.000Z',
      prepay: { on: false, staff: null },
      note: null,
    });
    expect(items[0]).toMatchObject({ account: false, email: null, orders: 1, spentPaisa: 0 });
  });

  it('counts who must pay first: two parcels or more came back', async () => {
    for (const day of ['01', '02']) {
      await order({ phone: '+923001110001', placedAt: `2026-12-${day}T10:00:00Z`, outcome: 'RETURNED_TO_ORIGIN' });
    }
    await order({ phone: '+923002220002', placedAt: '2026-12-03T10:00:00Z', outcome: 'RETURNED_TO_ORIGIN' });
    await order({ phone: '+923003330003', placedAt: '2026-12-04T10:00:00Z', outcome: 'DELIVERED' });

    const { items, summary } = await list();
    expect(summary).toEqual({ customers: 3, withAccount: 0, refused: 2, prepayOnly: 1 });
    expect(items.map((c) => [c.phone, c.refused, c.cancelled])).toEqual([
      ['+923003330003', 0, 0],
      ['+923002220002', 1, 0],
      ['+923001110001', 2, 0],
    ]);
  });

  it('finds a customer by name, phone in any form, its last digits, or one of their order numbers', async () => {
    const theirs = await order({ phone: '+923001110001', name: 'Hamza Ali', placedAt: '2026-12-01T10:00:00Z' });
    await order({ phone: '+923001110001', name: 'Hamza', placedAt: '2026-12-02T10:00:00Z' });
    await order({ phone: '+923002220002', name: 'Sana Iqbal', placedAt: '2026-12-03T10:00:00Z' });
    const phones = async (q: string) => (await list(`?q=${encodeURIComponent(q)}`)).items.map((c) => c.phone);

    expect(await phones('hamza ali')).toEqual(['+923001110001']);
    expect(await phones('0300 1110001')).toEqual(['+923001110001']);
    expect(await phones('0002')).toEqual(['+923002220002']);
    // One of their orders: the customer with all their orders, not that order alone.
    expect(await phones(`RP-${theirs.number}`)).toEqual(['+923001110001']);
    expect((await list(`?q=RP-${theirs.number}`)).items[0]!.orders).toBe(2);
    expect(await phones('nobody')).toEqual([]);
  });

  it('filters by city, refusals and account, and sorts by orders or spend', async () => {
    const account = await db.user.create({ data: { email: 'sana@example.test', name: 'Sana' } });
    await order({
      phone: '+923001110001',
      city: 'Karachi',
      placedAt: '2026-12-01T10:00:00Z',
      outcome: 'DELIVERED',
      total: 300_000,
    });
    await order({
      phone: '+923002220002',
      city: 'karachi',
      placedAt: '2026-12-02T10:00:00Z',
      outcome: 'RETURNED_TO_ORIGIN',
      userId: account.id,
    });
    await order({ phone: '+923002220002', city: 'Karachi', placedAt: '2026-12-03T10:00:00Z' });
    await order({ phone: '+923003330003', city: 'Multan', placedAt: '2026-12-04T10:00:00Z', outcome: 'DELIVERED' });
    const phones = async (q: string) => (await list(q)).items.map((c) => c.phone);

    expect(await phones('?city=KARACHI')).toEqual(['+923002220002', '+923001110001']);
    expect(await phones('?refused=1')).toEqual(['+923002220002']);
    expect(await phones('?account=yes')).toEqual(['+923002220002']);
    expect(await phones('?account=no')).toEqual(['+923003330003', '+923001110001']);
    expect(await phones('?sort=orders')).toEqual(['+923002220002', '+923003330003', '+923001110001']);
    expect(await phones('?sort=spent')).toEqual(['+923001110001', '+923003330003', '+923002220002']);
    // Filters narrow the list, never the summary.
    const filtered = await list('?city=Multan');
    expect(filtered.total).toBe(1);
    expect(filtered.summary.customers).toBe(3);
  });

  it('pages by 50, and still counts the customers past the last page', async () => {
    for (let i = 0; i < 51; i++) {
      await order({
        phone: `+92300${String(1_000_000 + i)}`,
        placedAt: `2026-12-01T10:${String(i).padStart(2, '0')}:00Z`,
      });
    }
    const first = await list();
    expect(first).toMatchObject({ total: 51, page: 1, pageCount: 2 });
    expect(first.items).toHaveLength(50);
    expect((await list('?page=2')).items.map((c) => c.phone)).toEqual(['+923001000000']);
    expect(await list('?page=3')).toMatchObject({ items: [], total: 51 });
  });

  it('exports the list as CSV, every page of it, with the filters', async () => {
    await order({
      phone: '+923001110001',
      name: 'Hamza, Ali',
      email: 'h@example.test',
      city: 'Karachi',
      placedAt: '2026-12-01T20:00:00Z',
      outcome: 'DELIVERED',
      total: 109_550,
    });
    await order({ phone: '+923002220002', city: 'Multan', placedAt: '2026-12-02T10:00:00Z' });

    const res = await staff('GET', `${URL}/export?city=Karachi`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="customers-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.body.split('\r\n')).toEqual([
      '﻿Customer,Phone,Email,City,Account,Orders,Delivered,Refused,Cancelled,Spent (Rs),First order,Last order,Prepay only',
      // Days in Pakistan: 20:00 UTC is the next morning there.
      // Rupees from whole paisa, never through a float.
      '"Hamza, Ali",0300 1110001,h@example.test,Karachi,No,1,1,0,0,1095.50,2026-12-02,2026-12-02,No',
      '',
    ]);
  });
});

describe('prepay only, set by staff', () => {
  /** As the panel sends it: the refusals it showed (`refused`). */
  const setPrepay = (who: Browser, phone: string, prepayOnly: boolean, refused = 0) =>
    who('PUT', `${URL}/prepay`, { phone, prepayOnly, refused });
  const prepayOf = async (phone: string) => (await list()).items.find((c) => c.phone === phone)!.prepay;

  it('is for staff only, for a mobile number', async () => {
    expect((await setPrepay(browserFor(app), '0300 1110001', true)).statusCode).toBe(401);
    expect((await setPrepay(await signedUpCustomer(app), '0300 1110001', true)).statusCode).toBe(401);
    expect((await setPrepay(staff, '042 1234567', true)).statusCode).toBe(400);
    expect((await staff('PUT', `${URL}/prepay`, { phone: '0300 1110001', refused: 0 })).statusCode).toBe(400);
    expect((await staff('PUT', `${URL}/prepay`, { phone: '0300 1110001', prepayOnly: true })).statusCode).toBe(400);
    expect(await db.prepayRule.count()).toBe(0);
  });

  it('puts a number on prepay or lifts it, saying who and when; a lift lasts until another parcel comes back', async () => {
    for (const day of ['01', '02']) {
      await order({ phone: '+923001110001', placedAt: `2026-12-${day}T10:00:00Z`, outcome: 'RETURNED_TO_ORIGIN' });
    }
    await order({ phone: '+923002220002', placedAt: '2026-12-03T10:00:00Z', outcome: 'DELIVERED' });
    // The 2-refusal rule alone.
    expect(await prepayOf('+923001110001')).toEqual({ on: true, staff: null });
    expect(await prepayOf('+923002220002')).toEqual({ on: false, staff: null });

    // On for a number with no refusals; lifted for one with two. However the number is written.
    const on = await setPrepay(staff, '0300 2220002', true);
    expect(on.statusCode).toBe(200);
    expect(on.json()).toEqual({
      phone: '+923002220002',
      prepay: { on: true, staff: { choice: 'on', by: 'Ayesha', at: expect.any(String) } },
    });
    await setPrepay(staff, '+923001110001', false, 2);
    expect(await prepayOf('+923001110001')).toEqual({
      on: false,
      staff: { choice: 'lifted', by: 'Ayesha', at: expect.any(String) },
    });
    expect(await prepayOf('+923002220002')).toMatchObject({ on: true, staff: { choice: 'on' } });
    expect((await list()).summary.prepayOnly).toBe(1);

    // A third parcel comes back: the lift covered the first two only.
    await order({ phone: '+923001110001', placedAt: '2026-12-04T10:00:00Z', outcome: 'RETURNED_TO_ORIGIN' });
    expect(await prepayOf('+923001110001')).toEqual({ on: true, staff: null });
    expect((await list()).summary.prepayOnly).toBe(2);

    // Back to what the rule says: staff's choice is dropped.
    await setPrepay(staff, '0300 2220002', false);
    expect(await prepayOf('+923002220002')).toEqual({ on: false, staff: null });
    expect(await db.prepayRule.count({ where: { phone: '+923002220002' } })).toBe(0);
  });

  it('won’t lift a number for refusals staff didn’t see: another parcel came back since the panel loaded', async () => {
    for (const day of ['01', '02', '03']) {
      await order({ phone: '+923001110001', placedAt: `2026-12-${day}T10:00:00Z`, outcome: 'RETURNED_TO_ORIGIN' });
    }
    // The panel showed 2; a colleague has marked a third since.
    const stale = await setPrepay(staff, '0300 1110001', false, 2);
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ error: { code: 'PREPAY_CHANGED' } });
    expect(await db.prepayRule.count()).toBe(0);
    expect(await prepayOf('+923001110001')).toEqual({ on: true, staff: null });
  });

  it('says so in the export', async () => {
    await order({ phone: '+923002220002', placedAt: '2026-12-03T10:00:00Z' });
    await setPrepay(staff, '0300 2220002', true);
    const csv = (await staff('GET', `${URL}/export`)).body;
    expect(csv).toContain('Prepay only');
    expect(csv).toMatch(/0300 2220002,.*,Yes\r?$/m);
  });
});

describe('notes on a customer', () => {
  const setNote = (who: Browser, phone: string, note: string) => who('PUT', `${URL}/note`, { phone, note });
  const noteOf = async (phone: string) => (await list()).items.find((c) => c.phone === phone)!.note;

  it('are kept by number, saying who wrote them and when; blank clears them', async () => {
    await order({ phone: '+923001110001', placedAt: '2026-12-01T10:00:00Z', outcome: 'RETURNED_TO_ORIGIN' });
    expect(await noteOf('+923001110001')).toBeNull();

    const saved = await setNote(staff, '0300 1110001', '  Refused 1 Dec: ordered by mistake. ');
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual({
      phone: '+923001110001',
      note: { text: 'Refused 1 Dec: ordered by mistake.', by: 'Ayesha', at: expect.any(String) },
    });
    expect(await noteOf('+923001110001')).toMatchObject({ text: 'Refused 1 Dec: ordered by mistake.', by: 'Ayesha' });

    // Changed: the newer text, still one note.
    await setNote(staff, '+923001110001', 'Prefers WhatsApp after 5 pm.');
    expect(await noteOf('+923001110001')).toMatchObject({ text: 'Prefers WhatsApp after 5 pm.' });
    expect(await db.customerNote.count()).toBe(1);

    const cleared = await setNote(staff, '+923001110001', '   ');
    expect(cleared.json()).toEqual({ phone: '+923001110001', note: null });
    expect(await noteOf('+923001110001')).toBeNull();
    expect(await db.customerNote.count()).toBe(0);
  });

  it('saved again unchanged, still say who wrote them and when', async () => {
    await order({ phone: '+923001110001', placedAt: '2026-12-01T10:00:00Z' });
    const bilal = await enrolledStaff(app, db, 'bilal@example.test');
    await db.user.update({ where: { email: 'bilal@example.test' }, data: { name: 'Bilal' } });
    const written = (await setNote(staff, '0300 1110001', 'Call after 5 pm.')).json().note;

    // Bilal opens the customer and presses Save without changing a thing.
    expect((await setNote(bilal, '0300 1110001', ' Call after 5 pm. ')).json().note).toEqual(written);
    expect(await noteOf('+923001110001')).toEqual(written);

    await setNote(bilal, '0300 1110001', 'Call after 6 pm.');
    expect(await noteOf('+923001110001')).toMatchObject({ text: 'Call after 6 pm.', by: 'Bilal' });
  });

  it('saved just as a colleague’s first notes go in, keep the later ones and never answer an error', async () => {
    await order({ phone: '+923001110001', placedAt: '2026-12-01T10:00:00Z' });
    let ours: ReturnType<typeof setNote> | undefined;
    await db.$transaction(
      async (tx) => {
        // The colleague's notes, not yet committed: our save waits on them, then goes in after.
        await tx.customerNote.create({ data: { phone: '+923001110001', note: 'Call after 5 pm.' } });
        ours = setNote(staff, '0300 1110001', 'Call after 6 pm.');
        await expect
          .poll(
            async () =>
              (
                await db.$queryRaw<{ n: number }[]>`
                  SELECT count(*)::int AS n FROM pg_stat_activity
                  WHERE wait_event_type = 'Lock' AND query LIKE 'INSERT INTO "public"."CustomerNote"%'`
              )[0]!.n,
            { timeout: 8_000 },
          )
          .toBe(1);
      },
      { timeout: 10_000 },
    );
    expect((await ours!).statusCode).toBe(200);
    expect(await noteOf('+923001110001')).toMatchObject({ text: 'Call after 6 pm.', by: 'Ayesha' });
  });

  it('show on each of the customer’s orders, for whoever calls them', async () => {
    const placed = await order({ phone: '+923001110001', placedAt: '2026-12-02T10:00:00Z' });
    const other = await order({ phone: '+923002220002', placedAt: '2026-12-02T11:00:00Z' });
    await setNote(staff, '+923001110001', 'Call after 5 pm.');
    expect((await staff('GET', `/api/v1/admin/orders/${placed.id}`)).json().staffNote).toMatchObject({
      text: 'Call after 5 pm.',
      by: 'Ayesha',
    });
    expect((await staff('GET', `/api/v1/admin/orders/${other.id}`)).json().staffNote).toBeNull();
  });

  it('are for staff only, for a mobile number, up to 1,000 characters', async () => {
    expect((await setNote(browserFor(app), '0300 1110001', 'x')).statusCode).toBe(401);
    expect((await setNote(await signedUpCustomer(app), '0300 1110001', 'x')).statusCode).toBe(401);
    expect(
      (await staff('PUT', `${URL}/note`, { phone: '0300 1110001', note: 'x' }, { origin: 'https://evil.example' }))
        .statusCode,
    ).toBe(403);
    expect((await setNote(staff, '042 1234567', 'x')).statusCode).toBe(400);
    expect((await setNote(staff, '0300 1110001', 'x'.repeat(1001))).statusCode).toBe(400);
    expect(await db.customerNote.count()).toBe(0);
  });
});
