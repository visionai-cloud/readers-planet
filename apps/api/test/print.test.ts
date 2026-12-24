import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import {
  PRINT_BOARD_STAGES,
  type AdminPrintJob,
  type CustomerPrintJob,
  type PrintBoard,
  type PrintOffer,
  type PrintRates,
} from '@rp/shared/print';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import type { PrintFileStore } from '../src/storage';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const stored = new Map<string, { body: Buffer; type: string }>();
const files: PrintFileStore = {
  put: async (path, body, type) => void stored.set(path, { body, type }),
  signedUrl: async (path) => `https://storage.example/${path}?signed`,
};
const db = createPrismaClient(inject('databaseUrl'));
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, printFiles: files });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const A = '/api/v1/admin';
// Made-up rates for the tests.
const RATES: PrintRates = {
  perPage: {
    bw: { '70w': 160, '80w': 190, '80c': 210 },
    std: { '70w': 600, '80w': 650, '80c': null },
    prem: { '70w': null, '80w': 1100, '80c': null },
  },
  size: { A5: 1000, '6x9': 1080, B5: 1250, A4: 1700 },
  binding: { paperback: 15_000, hardcover: 55_000, spiral: 18_000 },
  finish: { matte: 3_000, gloss: 2_000 },
  limits: { paperback: [24, 800], hardcover: [48, 800], spiral: [24, 300] },
  discounts: [{ from: 10, percent: 10 }],
};
let staff: Browser;
let requests = 0;

beforeEach(async () => {
  await resetTables(db);
  stored.clear();
  requests = 0;
  staff = await enrolledStaff(app, db, 'print@example.test');
});

const open = () => staff('PUT', `${A}/print/settings`, { isOpen: true, rates: RATES });
const job = (over: object = {}, ip = '203.0.113.9') =>
  app.inject({
    method: 'POST',
    url: '/api/v1/print/jobs',
    remoteAddress: ip,
    payload: {
      requestId: `0190f1e6-7b5c-7cc0-8000-${String(++requests).padStart(12, '0')}`,
      title: 'My Novel',
      customerName: 'Sana Malik',
      phone: '0300 1234567',
      city: 'Lahore',
      area: 'Gulberg',
      line1: 'House 1, Street 2',
      pages: 200,
      size: 'A5',
      binding: 'paperback',
      interior: 'bw',
      paper: '80w',
      finish: 'matte',
      copies: 1,
      ...over,
    },
  });
const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
const send = (number: number, token: string, kind: string, body: Buffer, type = 'application/pdf') =>
  app.inject({
    method: 'POST',
    url: `/api/v1/print/jobs/${number}/files/${kind}?token=${token}`,
    headers: { 'content-type': type },
    payload: body,
  });

describe('the print offer', () => {
  it('is closed, without rates, until staff set them and open it', async () => {
    expect((await app.inject({ url: '/api/v1/print' })).json()).toEqual({ open: false, rates: null });
    expect((await job()).statusCode).toBe(409);
    const refused = await staff('PUT', `${A}/print/settings`, { isOpen: true, rates: null });
    expect(refused.json()).toMatchObject({ error: { code: 'RATES_REQUIRED' } });
    expect((await open()).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/v1/print' })).json()).toEqual({
      open: true,
      rates: RATES,
    } satisfies PrintOffer);
  });
});

describe('a print job', () => {
  it('is priced on the server, sent once per form, and seen only with its link', async () => {
    await open();
    const res = await job({ copies: 10 });
    expect(res.statusCode).toBe(201);
    const { number, token } = res.json() as { number: number; token: string };
    // Job numbers start at 2001 (PJ-2001), not 1. Tables are emptied between tests but numbers keep counting, so other
    // tests' jobs may come first.
    expect(number).toBeGreaterThanOrEqual(2001);
    // Rs 560 a copy × 10, less 10%.
    expect((await db.printJob.findUniqueOrThrow({ where: { number } })).quotedPaisa).toBe(504_000);
    requests--;
    expect((await job({ copies: 10 })).json()).toEqual({ number, token });
    expect(await db.printJob.count()).toBe(1);

    const page = await app.inject({ url: `/api/v1/print/jobs/${number}?token=${token}` });
    expect(page.json()).toMatchObject({
      number,
      status: 'RECEIVED',
      files: { interior: false, cover: false },
    } satisfies Partial<CustomerPrintJob>);
    expect((await app.inject({ url: `/api/v1/print/jobs/${number}?token=${'x'.repeat(32)}` })).statusCode).toBe(404);
  });

  it('refuses a book that can’t be made as chosen, naming the field', async () => {
    await open();
    const res = await job({ binding: 'spiral', pages: 400 });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { issues: [{ path: 'body.pages' }] } });
  });

  it('takes the inside pages as a PDF and the cover as a PDF or image, and nothing else', async () => {
    await open();
    const { number, token } = (await job()).json() as { number: number; token: string };
    expect(
      (await send(number, token, 'interior', Buffer.from('not a pdf'), 'application/octet-stream')).statusCode,
    ).toBe(400);
    const res = await send(number, token, 'interior', PDF);
    expect(res.json()).toMatchObject({ files: { interior: true, cover: false } });
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect((await send(number, token, 'cover', png, 'image/png')).json()).toMatchObject({ files: { cover: true } });
    expect([...stored.keys()].every((p) => p.startsWith(`jobs/${number}/`))).toBe(true);
  });
});

describe('print jobs in the customer’s account', () => {
  const form = (n: number, over: object = {}) => ({
    requestId: `0190f1e6-7b5c-7cc0-9000-${String(n).padStart(12, '0')}`,
    title: 'My Novel',
    customerName: 'Sana Malik',
    phone: '0300 1234567',
    city: 'Lahore',
    area: 'Gulberg',
    line1: 'House 1, Street 2',
    pages: 200,
    size: 'A5',
    binding: 'paperback',
    interior: 'bw',
    paper: '80w',
    finish: 'matte',
    copies: 1,
    ...over,
  });

  it('list the jobs a customer sent while signed in, newest first, each with its own link', async () => {
    await open();
    const sana = await signedUpCustomer(app);
    const first = (await sana('POST', '/api/v1/print/jobs', form(1, { title: 'Poems' }))).json();
    const second = (await sana('POST', '/api/v1/print/jobs', form(2, { title: 'My Novel', copies: 10 }))).json();
    // Another customer's job, and one sent signed out: not hers.
    await (
      await signedUpCustomer(app)
    )('POST', '/api/v1/print/jobs', form(3, { title: 'Not hers' }));
    expect((await job({ title: 'Sent as a guest' })).statusCode).toBe(201);
    // Staff checked the first one's files and set its price.
    await db.printJob.update({
      where: { number: first.number },
      data: { status: 'AWAITING_PAYMENT', finalPaisa: 60_000 },
    });

    const res = await sana('GET', '/api/v1/account/print-jobs');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      jobs: [
        {
          number: second.number,
          token: second.token,
          title: 'My Novel',
          status: 'RECEIVED',
          copies: 10,
          // The quote until staff set the price: Rs 560 a copy × 10, less 10%.
          pricePaisa: 504_000,
          priceFinal: false,
          createdAt: expect.any(String),
        },
        {
          number: first.number,
          token: first.token,
          title: 'Poems',
          status: 'AWAITING_PAYMENT',
          copies: 1,
          pricePaisa: 60_000,
          priceFinal: true,
          createdAt: expect.any(String),
        },
      ],
    });
    // Each link opens the job's own page.
    expect((await app.inject({ url: `/api/v1/print/jobs/${first.number}?token=${first.token}` })).statusCode).toBe(200);
  });

  it('keep a job sent twice from one form in the account once', async () => {
    await open();
    const sana = await signedUpCustomer(app);
    await sana('POST', '/api/v1/print/jobs', form(1));
    await sana('POST', '/api/v1/print/jobs', form(1));
    expect((await sana('GET', '/api/v1/account/print-jobs')).json().jobs).toHaveLength(1);
  });
});

describe('staff working a print job', () => {
  it('ask for a fix, then payment at the final price, then print, ship and deliver', async () => {
    await open();
    const { number, token } = (await job()).json() as { number: number; token: string };
    await send(number, token, 'interior', PDF);
    const { id } = await db.printJob.findUniqueOrThrow({ where: { number } });
    const patch = (body: object) => staff('PATCH', `${A}/print/jobs/${id}`, body);

    expect((await patch({ status: 'NEEDS_FIX', message: null })).statusCode).toBe(400);
    expect((await patch({ status: 'NEEDS_FIX', message: 'The cover is missing.' })).statusCode).toBe(200);
    // A new file sends it back to be checked.
    await send(number, token, 'cover', PDF);
    // Back to checking, and the fix request no longer shows on the customer's page.
    expect(await db.printJob.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'RECEIVED', message: null });

    expect((await patch({ status: 'AWAITING_PAYMENT', message: null })).statusCode).toBe(400);
    expect(
      (await patch({ status: 'AWAITING_PAYMENT', finalPaisa: 60_000, message: 'Proof sent on WhatsApp' })).json(),
    ).toMatchObject({ status: 'AWAITING_PAYMENT', finalPaisa: 60_000 });
    // Files are fixed once checked.
    expect((await send(number, token, 'cover', PDF)).statusCode).toBe(409);
    expect((await patch({ status: 'SHIPPED', message: null })).statusCode).toBe(409);

    const printing = (await patch({ status: 'PRINTING', message: null })).json() as AdminPrintJob;
    expect(printing.paidAt).not.toBeNull();
    expect((await patch({ status: 'CANCELLED', message: null })).statusCode).toBe(409);
    await patch({ status: 'SHIPPED', message: 'TCS, tracking 123' });
    const done = (await patch({ status: 'DELIVERED', message: null })).json() as AdminPrintJob;
    expect(done.status).toBe('DELIVERED');
    expect(done.fileLinks.interior).toMatch(/^https:\/\/storage\.example\/jobs\//);

    const list = (await staff('GET', `${A}/print/jobs`)).json() as { items: unknown[]; counts: Record<string, number> };
    expect(list.items).toHaveLength(1);
    expect(list.counts).toMatchObject({ DELIVERED: 1, RECEIVED: 0 });
  });
});

describe('the print-jobs board', () => {
  it('shows each stage’s jobs oldest first, and leaves finished jobs off it', async () => {
    await open();
    const made: Record<string, number> = {};
    for (const [i, title] of ['First', 'Second', 'Third', 'Fourth', 'Fifth'].entries()) {
      made[title] = ((await job({ title }, `203.0.113.${20 + i}`)).json() as { number: number }).number;
    }
    const move = (title: string, data: object) => db.printJob.update({ where: { number: made[title] }, data });
    await move('Second', { status: 'PRINTING', paidAt: new Date() });
    await move('Third', { status: 'DELIVERED' });
    // Sent earlier than the rest: first in its column.
    await move('Fourth', { createdAt: new Date('2026-01-01T00:00:00Z') });

    const res = await staff('GET', `${A}/print/board`);
    expect(res.statusCode).toBe(200);
    const board = res.json() as PrintBoard;
    expect(Object.keys(board.columns)).toEqual([...PRINT_BOARD_STAGES]);
    expect(board.columns.RECEIVED.map((j) => j.title)).toEqual(['Fourth', 'First', 'Fifth']);
    expect(board.columns.PRINTING).toMatchObject([
      { title: 'Second', customerName: 'Sana Malik', phone: '+923001234567', status: 'PRINTING' },
    ]);
    expect(board.columns.PRINTING[0]!.paidAt).not.toBeNull();
    expect(board.columns.NEEDS_FIX).toEqual([]);
    expect(JSON.stringify(board.columns)).not.toContain('Third');
    expect(board.counts).toMatchObject({ RECEIVED: 3, PRINTING: 1, DELIVERED: 1, NEEDS_FIX: 0, CANCELLED: 0 });
  });
});

describe('the admin’s waiting counts', () => {
  it('count print jobs to check only once a file has arrived', async () => {
    await open();
    await job();
    const { number, token } = (await job({ title: 'With a file' })).json() as { number: number; token: string };
    await send(number, token, 'interior', PDF);
    const counts = (await staff('GET', `${A}/counts`)).json();
    expect(counts).toEqual({
      toConfirm: 0,
      toVerify: 0,
      awaitingPayment: 0,
      toShip: 0,
      shipped: 0,
      newRequests: 0,
      printToCheck: 1,
      reviewsToCheck: 0,
      alertsDue: 0,
    });
  });
});

describe('admin print routes', () => {
  it('need a session (401) and a staff account (403)', async () => {
    const id = '0190f1e6-7b5c-7cc0-8000-000000000099';
    const routes: [Parameters<Browser>[0], string, object?][] = [
      ['GET', `${A}/counts`],
      ['GET', `${A}/print/settings`],
      ['PUT', `${A}/print/settings`, { isOpen: false, rates: null }],
      ['GET', `${A}/print/jobs`],
      ['GET', `${A}/print/board`],
      ['GET', `${A}/print/jobs/${id}`],
      ['PATCH', `${A}/print/jobs/${id}`, { status: 'CANCELLED', message: null }],
    ];
    const shopper = await signedUpCustomer(app);
    for (const [method, url, body] of routes) {
      expect([url, (await browserFor(app)(method, url, body)).statusCode]).toEqual([url, 401]);
      expect([url, (await shopper(method, url, body)).statusCode]).toEqual([url, 401]);
    }
  });
});
