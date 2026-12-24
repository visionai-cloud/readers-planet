import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AdminReport } from '@rp/shared/reports';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { adminReport } from '../src/orders/reports';
import { browserFor, enrolledStaff, signedUpCustomer, type Browser } from './session';
import { TEST_AUTH } from './test-env';

// The admin's Reports (design: admin/reports.html), from orders as they stand.

const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

let staff: Browser;
const editions = new Map<string, string>();

beforeEach(async () => {
  await resetTables(db);
  editions.clear();
  staff = await enrolledStaff(app, db, 'reports@example.test');
  for (const slug of ['atomic-habits', 'peer-e-kamil']) {
    const work = await db.work.create({ data: { slug, title: slug.replace(/-/g, ' '), originalLanguage: 'en' } });
    const edition = await db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: work.title,
        languageCode: 'en',
        format: 'PAPERBACK',
        pricePaisa: 100_000,
      },
    });
    editions.set(slug, edition.id);
  }
});

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

type Outcome = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'returned' | 'cancelled';
/** An order as it stands after its journey; one copy of Atomic Habits unless said otherwise. */
async function order(o: {
  placedAt: Date;
  outcome?: Outcome;
  method?: 'COD' | 'BANK_TRANSFER';
  city?: string;
  lines?: [string, number][];
}) {
  const lines = o.lines ?? [['atomic-habits', 1]];
  const subtotal = lines.reduce((sum, [, n]) => sum + n * 100_000, 0);
  const outcome = o.outcome ?? 'delivered';
  const state = {
    pending: {},
    confirmed: { status: 'CONFIRMED', confirmedAt: o.placedAt },
    shipped: { status: 'CONFIRMED', confirmedAt: o.placedAt, fulfilmentStatus: 'SHIPPED' },
    delivered: { status: 'COMPLETED', confirmedAt: o.placedAt, fulfilmentStatus: 'DELIVERED', paymentStatus: 'PAID' },
    // A parcel that came back closes its order (admin-orders.ts returnOrder).
    returned: { status: 'CANCELLED', confirmedAt: o.placedAt, fulfilmentStatus: 'RETURNED_TO_ORIGIN' },
    cancelled: { status: 'CANCELLED' },
  }[outcome] as object;
  const created = await db.order.create({
    data: {
      customerName: 'Reader',
      phone: '+923001110001',
      shipCity: o.city ?? 'Lahore',
      shipArea: 'Gulberg III',
      shipLine1: 'House 12',
      paymentMethod: o.method ?? 'COD',
      subtotalPaisa: subtotal,
      shippingPaisa: 20_000,
      totalPaisa: subtotal + 20_000,
      placedAt: o.placedAt,
      ...state,
    },
  });
  for (const [slug, quantity] of lines) {
    await db.orderItem.create({
      data: {
        orderId: created.id,
        editionId: editions.get(slug)!,
        title: slug,
        formatLabel: 'Paperback',
        unitPricePaisa: 100_000,
        quantity,
        lineTotalPaisa: quantity * 100_000,
      },
    });
  }
}

async function printJob(paidAt: Date | null, finalPaisa: number | null, quotedPaisa = 50_000) {
  await db.printJob.create({
    data: {
      requestId: crypto.randomUUID(),
      accessTokenHash: 'a'.repeat(64),
      title: 'My Novel',
      customerName: 'Sana',
      phone: '+923001234567',
      city: 'Lahore',
      area: 'Gulberg',
      line1: 'House 1',
      pages: 200,
      size: 'A5',
      binding: 'paperback',
      interior: 'bw',
      paper: '80w',
      finish: 'matte',
      copies: 1,
      quotedPaisa,
      finalPaisa,
      paidAt,
      status: paidAt ? 'PRINTING' : 'RECEIVED',
    },
  });
}

const report = async (query = '') => {
  const res = await staff('GET', `/api/v1/admin/reports${query}`);
  expect(res.statusCode).toBe(200);
  return res.json() as AdminReport;
};

describe('GET /api/v1/admin/reports', () => {
  it('adds up the last 30 days against the 30 before: sales, orders, print sales and returned parcels', async () => {
    // These 30 days: three delivered (one by bank transfer), one on its way, one refused at the door, one cancelled.
    await order({ placedAt: daysAgo(2), lines: [['atomic-habits', 2]] });
    await order({ placedAt: daysAgo(3) });
    await order({ placedAt: daysAgo(4), method: 'BANK_TRANSFER' });
    await order({ placedAt: daysAgo(5), outcome: 'shipped' });
    await order({ placedAt: daysAgo(6), outcome: 'returned' });
    await order({ placedAt: daysAgo(7), outcome: 'cancelled' });
    // The 30 before: one delivered. Older: nothing counts.
    await order({ placedAt: daysAgo(40) });
    await order({ placedAt: daysAgo(70) });
    // Print jobs paid these days (staff's price, else the quote), one before, one not paid yet.
    await printJob(daysAgo(1), 300_000);
    await printJob(daysAgo(8), null, 120_000);
    await printJob(daysAgo(45), 90_000);
    await printJob(null, null);

    const r = await report();
    expect(r.period).toBe('30d');
    expect(r.current.to).toBe(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()));
    // Not cancelled (a refused parcel's order is cancelled too): Rs 2,200 + Rs 1,200 × 3.
    expect(r.orders).toEqual({ now: 4, before: 1 });
    expect(r.sales).toEqual({ now: 580_000, before: 120_000 });
    expect(r.printSales).toEqual({ now: 420_000, before: 90_000 });
    // Of the five sent these days, one came back; of the one sent before, none.
    expect(r.returned).toEqual({ now: 20, before: 0 });
  });

  it('follows cash-on-delivery orders from placed to paid, and how customers pay', async () => {
    await order({ placedAt: daysAgo(2), outcome: 'pending' });
    await order({ placedAt: daysAgo(2), outcome: 'cancelled' });
    await order({ placedAt: daysAgo(3), outcome: 'confirmed' });
    await order({ placedAt: daysAgo(3), outcome: 'shipped' });
    await order({ placedAt: daysAgo(4) });
    await order({ placedAt: daysAgo(4) });
    await order({ placedAt: daysAgo(5), outcome: 'returned' });
    await order({ placedAt: daysAgo(5), method: 'BANK_TRANSFER' });

    const r = await report();
    expect(r.codFunnel).toEqual({ placed: 7, confirmed: 5, shipped: 4, delivered: 2, returned: 1 });
    // Not cancelled: five on cash on delivery, one by bank transfer.
    expect(r.payments).toEqual([
      { method: 'COD', orders: 5 },
      { method: 'BANK_TRANSFER', orders: 1 },
    ]);
  });

  it('gives each city’s share of parcels returned, once ten have been sent there', async () => {
    for (let i = 0; i < 10; i++) {
      await order({ placedAt: daysAgo(2), city: 'Lahore', outcome: i < 2 ? 'returned' : 'delivered' });
    }
    for (let i = 0; i < 10; i++) {
      await order({ placedAt: daysAgo(3), city: 'Peshawar', outcome: i < 4 ? 'returned' : 'delivered' });
    }
    // Nine sent to Quetta, all came back: too few to call a rate. Bank transfers aren't refused at the door.
    for (let i = 0; i < 9; i++) await order({ placedAt: daysAgo(3), city: 'Quetta', outcome: 'returned' });
    for (let i = 0; i < 10; i++) await order({ placedAt: daysAgo(4), city: 'Multan', method: 'BANK_TRANSFER' });

    expect((await report()).returnsByCity).toEqual([
      { city: 'Peshawar', sent: 10, returned: 4 },
      { city: 'Lahore', sent: 10, returned: 2 },
    ]);
  });

  it('lists the books with the most copies, and what they came to', async () => {
    await order({ placedAt: daysAgo(2), lines: [['peer-e-kamil', 3]] });
    await order({
      placedAt: daysAgo(3),
      lines: [
        ['atomic-habits', 1],
        ['peer-e-kamil', 1],
      ],
    });
    await order({ placedAt: daysAgo(4), lines: [['atomic-habits', 9]], outcome: 'cancelled' });
    expect((await report()).topBooks).toEqual([
      { slug: 'peer-e-kamil', title: 'peer e kamil', coverPath: null, copies: 4, salesPaisa: 400_000 },
      { slug: 'atomic-habits', title: 'atomic habits', coverPath: null, copies: 1, salesPaisa: 100_000 },
    ]);
  });

  it('reports this month against the same days of last month, in Pakistan days', async () => {
    // 1 Dec 00:30 in Pakistan is still 30 Nov in UTC.
    await order({ placedAt: new Date('2026-11-30T19:30:00Z') });
    await order({ placedAt: new Date('2026-12-24T10:00:00Z') });
    // Last month: 1 to 24 November counts, the 25th doesn't.
    await order({ placedAt: new Date('2026-11-10T10:00:00Z'), lines: [['atomic-habits', 3]] });
    await order({ placedAt: new Date('2026-11-25T10:00:00Z') });

    const r = await adminReport(db, 'month', '2026-12-24');
    expect(r.current).toEqual({ from: '2026-12-01', to: '2026-12-24' });
    expect(r.previous).toEqual({ from: '2026-11-01', to: '2026-11-24' });
    expect(r.orders).toEqual({ now: 2, before: 1 });
    expect(r.sales).toEqual({ now: 240_000, before: 320_000 });
  });

  it('is for staff only, and refuses a period it doesn’t know', async () => {
    expect((await browserFor(app)('GET', '/api/v1/admin/reports')).statusCode).toBe(401);
    expect((await (await signedUpCustomer(app))('GET', '/api/v1/admin/reports')).statusCode).toBe(401);
    expect((await staff('GET', '/api/v1/admin/reports?period=year')).statusCode).toBe(400);
    const empty = await report('?period=90d');
    expect(empty).toMatchObject({
      period: '90d',
      sales: { now: 0, before: 0 },
      returned: { now: null, before: null },
      codFunnel: { placed: 0, confirmed: 0, shipped: 0, delivered: 0, returned: 0 },
      payments: [],
      returnsByCity: [],
      topBooks: [],
    });
  });
});
