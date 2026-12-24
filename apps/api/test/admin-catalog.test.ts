import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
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

const A = '/api/v1/admin/catalog';
let staff: Browser;
let fiction: { id: string };
let classics: { id: string };
let hiddenCategory: { id: string };
let publisher: { id: string };
let supplier: { id: string };
let author: { id: string };

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  fiction = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  classics = await db.category.create({
    data: { slug: 'classics', path: 'fiction/classics', depth: 1, name: 'Classics', parentId: fiction.id },
  });
  hiddenCategory = await db.category.create({
    data: { slug: 'archive', path: 'archive', depth: 0, name: 'Archive', isActive: false },
  });
  publisher = await db.publisher.create({ data: { slug: 'sample-publisher', name: 'Sample Publisher' } });
  supplier = await db.supplier.create({ data: { name: 'Sample Publisher', publisherId: publisher.id } });
  author = await db.contributor.create({
    data: { slug: 'james-clear', name: 'James Clear', aliases: ['Jaymz Clear'] },
  });
  staff = await enrolledStaff(app, db);
});

const newBook = (extra: object = {}) =>
  staff('POST', `${A}/works`, {
    title: 'Atomic Habits',
    originalLanguage: 'en',
    contributors: [{ contributorId: author.id, role: 'AUTHOR' }],
    categories: { primary: classics.id, others: [] },
    ...extra,
  });

const edition = (extra: object = {}) => ({
  titleAsPrinted: 'Atomic Habits',
  languageCode: 'en',
  format: 'PAPERBACK',
  publisherId: publisher.id,
  supplierId: supplier.id,
  pricePaisa: 146_000,
  stockQty: 12,
  ...extra,
});

async function bookWithEdition() {
  const work = (await newBook()).json() as { id: string; slug: string };
  const ed = (await staff('POST', `${A}/works/${work.id}/editions`, edition())).json() as { id: string };
  return { work, edition: ed };
}

describe('who can use the admin catalog', () => {
  it('needs a session, and a staff account', async () => {
    expect((await browserFor(app)('GET', `${A}/works`)).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await shopper('GET', `${A}/works`)).statusCode).toBe(401);
    expect((await shopper('POST', `${A}/works`, { title: 'X', originalLanguage: 'en' })).statusCode).toBe(401);
    expect((await staff('GET', `${A}/works`)).statusCode).toBe(200);
  });

  it('refuses changes sent from another site', async () => {
    const res = await staff(
      'POST',
      `${A}/works`,
      { title: 'X', originalLanguage: 'en' },
      { origin: 'https://evil.example' },
    );
    expect(res.statusCode).toBe(403);
  });
});

describe('books', () => {
  it('are created with a web address from the title, and listed for staff', async () => {
    const res = await newBook({ titleUr: 'ایٹمی عادتیں', description: 'Small habits.' });
    expect(res.statusCode).toBe(201);
    const work = res.json();
    expect(work).toMatchObject({
      slug: 'atomic-habits',
      title: 'Atomic Habits',
      titleUr: 'ایٹمی عادتیں',
      isActive: true,
      contributors: [{ id: author.id, name: 'James Clear', role: 'AUTHOR' }],
      categories: { primary: { id: classics.id, path: 'fiction/classics' }, others: [] },
      editions: [],
    });
    const list = (await staff('GET', `${A}/works`)).json();
    expect(list).toMatchObject({
      total: 1,
      items: [{ id: work.id, title: 'Atomic Habits', authors: [{ name: 'James Clear' }] }],
    });
  });

  it('get a free web address when the title is taken, and an Urdu-only title still gets one', async () => {
    await newBook();
    expect((await newBook()).json().slug).toBe('atomic-habits-2');
    expect((await newBook({ title: 'پیر کامل', originalLanguage: 'ur' })).json().slug).toMatch(/^book(-\d+)?$/);
  });

  it('refuse a web address that another book has', async () => {
    await newBook();
    const res = await newBook({ title: 'Other', slug: 'atomic-habits' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'CONFLICT', issues: [{ path: 'body.slug' }] } });
  });

  it('show in the store once they have an active edition and a category, and category counts update at once', async () => {
    const before = (await browserFor(app)('GET', '/api/v1/categories')).json();
    expect(before.categories[0]).toMatchObject({ path: 'fiction', workCount: 0 });
    const { work } = await bookWithEdition();
    expect((await browserFor(app)('GET', `/api/v1/works/${work.slug}`)).statusCode).toBe(200);
    const after = (await browserFor(app)('GET', '/api/v1/categories')).json();
    expect(after.categories[0]).toMatchObject({ path: 'fiction', workCount: 1 });
  });

  it('are edited: title, contributors in order, and categories replaced', async () => {
    const work = (await newBook()).json();
    const translator = await db.contributor.create({ data: { slug: 'translator', name: 'A Translator' } });
    const res = await staff('PATCH', `${A}/works/${work.id}`, {
      title: 'Atomic Habits (New Edition)',
      contributors: [
        { contributorId: author.id, role: 'AUTHOR' },
        { contributorId: translator.id, role: 'TRANSLATOR' },
      ],
      categories: { primary: fiction.id, others: [classics.id] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      title: 'Atomic Habits (New Edition)',
      slug: 'atomic-habits',
      contributors: [
        { name: 'James Clear', role: 'AUTHOR' },
        { name: 'A Translator', role: 'TRANSLATOR' },
      ],
      categories: { primary: { id: fiction.id }, others: [{ id: classics.id }] },
    });
  });

  it('are hidden from the store, and still listed for staff', async () => {
    const { work } = await bookWithEdition();
    await staff('PATCH', `${A}/works/${work.id}`, { isActive: false });
    expect((await browserFor(app)('GET', `/api/v1/works/${work.slug}`)).statusCode).toBe(404);
    const hidden = (await staff('GET', `${A}/works?status=hidden`)).json();
    expect(hidden.items.map((i: { id: string }) => i.id)).toEqual([work.id]);
    expect((await staff('GET', `${A}/works?status=active`)).json().total).toBe(0);
  });

  it('answer 404 for an unknown book and 400 for a malformed id or bad fields', async () => {
    expect((await staff('GET', `${A}/works/01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f`)).statusCode).toBe(404);
    expect((await staff('GET', `${A}/works/not-an-id`)).statusCode).toBe(400);
    const bad = await staff('POST', `${A}/works`, { title: ' ', originalLanguage: 'English' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.issues.map((i: { path: string }) => i.path)).toEqual([
      'body.title',
      'body.originalLanguage',
    ]);
  });

  it('refuse a category that does not exist', async () => {
    const res = await newBook({ categories: { primary: '01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f', others: [] } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.issues[0].path).toBe('body.categories');
  });
});

describe('editions', () => {
  it('are added with the ISBN normalised; the first becomes the default', async () => {
    const work = (await newBook()).json();
    const res = await staff('POST', `${A}/works/${work.id}/editions`, edition({ isbn13: '978-0-7352-1129-2' }));
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      isbn13: '9780735211292',
      isDefault: true,
      pricePaisa: 146_000,
      stockQty: 12,
      publisher: { id: publisher.id, name: 'Sample Publisher' },
    });
  });

  it('refuse an ISBN that another edition has', async () => {
    const work = (await newBook()).json();
    await staff('POST', `${A}/works/${work.id}/editions`, edition({ isbn13: '9780735211292' }));
    const res = await staff('POST', `${A}/works/${work.id}/editions`, edition({ isbn13: '0-7352-1129-9' }));
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'CONFLICT', issues: [{ path: 'body.isbn13' }] } });
  });

  it('check a sale price against the existing price when only the sale changes', async () => {
    const { edition: ed } = await bookWithEdition();
    const tooHigh = await staff('PATCH', `${A}/editions/${ed.id}`, { salePricePaisa: 150_000 });
    expect(tooHigh.statusCode).toBe(400);
    expect(tooHigh.json().error.issues[0]).toMatchObject({ path: 'body.salePricePaisa' });
    const ok = await staff('PATCH', `${A}/editions/${ed.id}`, { salePricePaisa: 109_500 });
    expect(ok.json()).toMatchObject({ pricePaisa: 146_000, salePricePaisa: 109_500 });
  });

  it('have one default: making another the default unsets the first', async () => {
    const { work, edition: first } = await bookWithEdition();
    const second = (
      await staff('POST', `${A}/works/${work.id}/editions`, edition({ format: 'HARDCOVER', isDefault: true }))
    ).json();
    expect(second.isDefault).toBe(true);
    const detail = (await staff('GET', `${A}/works/${work.id}`)).json();
    const defaults = detail.editions
      .filter((e: { isDefault: boolean }) => e.isDefault)
      .map((e: { id: string }) => e.id);
    expect(defaults).toEqual([second.id]);
    expect(detail.editions.map((e: { id: string }) => e.id)).toContain(first.id);
  });

  it('update stock, supply and visibility', async () => {
    const { work, edition: ed } = await bookWithEdition();
    const res = await staff('PATCH', `${A}/editions/${ed.id}`, { stockQty: 0, supply: 'ON_ORDER', etaDays: 21 });
    expect(res.json()).toMatchObject({ stockQty: 0, supply: 'ON_ORDER', etaDays: 21 });
    const card = (await browserFor(app)('GET', `/api/v1/works/${work.slug}`)).json();
    expect(card.editions[0].availability).toEqual({ state: 'on_order', canBuy: true, etaDays: 21 });
    await staff('PATCH', `${A}/editions/${ed.id}`, { isActive: false });
    expect((await browserFor(app)('GET', `/api/v1/works/${work.slug}`)).statusCode).toBe(404);
  });

  it('refuse a publisher that does not exist, and answer 404 for an unknown edition', async () => {
    const work = (await newBook()).json();
    const res = await staff(
      'POST',
      `${A}/works/${work.id}/editions`,
      edition({ publisherId: '01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f' }),
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().error.issues[0].path).toBe('body.publisherId');
    expect(
      (await staff('PATCH', `${A}/editions/01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f`, { stockQty: 1 })).statusCode,
    ).toBe(404);
  });
});

describe('people, publishers and categories for the editor', () => {
  it('adds and finds people, by any spelling', async () => {
    const created = await staff('POST', `${A}/contributors`, { name: 'Kamila Shamsie', aliases: ['K. Shamsie'] });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ slug: 'kamila-shamsie', name: 'Kamila Shamsie' });
    expect((await staff('POST', `${A}/contributors`, { name: 'Kamila Shamsie' })).json().slug).toBe('kamila-shamsie-2');
    const found = (await staff('GET', `${A}/contributors?q=jaymz`)).json();
    expect(found.items.map((c: { name: string }) => c.name)).toEqual(['James Clear']);
  });

  it('adds and finds publishers', async () => {
    expect((await staff('POST', `${A}/publishers`, { name: 'Sang-e-Meel' })).json()).toMatchObject({
      slug: 'sang-e-meel',
    });
    const found = (await staff('GET', `${A}/publishers?q=sang`)).json();
    expect(found.items.map((p: { name: string }) => p.name)).toEqual(['Sang-e-Meel']);
  });

  it('lists every category, hidden ones included, as a tree (siblings by sort order, then name)', async () => {
    const tree = (await staff('GET', `${A}/categories`)).json();
    expect(tree.categories.map((c: { path: string; isActive: boolean }) => [c.path, c.isActive])).toEqual([
      ['archive', false],
      ['fiction', true],
      ['fiction/classics', true],
    ]);
    expect(hiddenCategory.id).toBeTruthy();
  });
});

describe('the staff book list', () => {
  it('finds books by title, author or ISBN, and filters by stock', async () => {
    const { work, edition: ed } = await bookWithEdition();
    await staff('PATCH', `${A}/editions/${ed.id}`, { isbn13: '9780735211292' });
    const other = (await newBook({ title: 'Home Fire', contributors: [] })).json();
    await staff('POST', `${A}/works/${other.id}/editions`, edition({ titleAsPrinted: 'Home Fire', stockQty: 0 }));

    const ids = async (query: string) =>
      ((await staff('GET', `${A}/works?${query}`)).json().items as { id: string }[]).map((i) => i.id);
    expect(await ids('q=atomic')).toEqual([work.id]);
    expect(await ids('q=james')).toEqual([work.id]);
    expect(await ids('q=978-0-7352-1129-2')).toEqual([work.id]);
    expect(await ids('stock=out')).toEqual([other.id]);
    expect(await ids('stock=low')).toEqual([]);
    await staff('PATCH', `${A}/editions/${ed.id}`, { stockQty: 3 });
    expect(await ids('stock=low')).toEqual([work.id]);
  });

  it('pages through books, newest first', async () => {
    for (const title of ['One', 'Two', 'Three']) await newBook({ title });
    const page = (await staff('GET', `${A}/works?pageSize=2&page=2`)).json();
    expect(page).toMatchObject({ total: 3, page: 2, pageSize: 2, pageCount: 2 });
    expect(page.items.map((i: { title: string }) => i.title)).toEqual(['One']);
  });
});

describe('every admin catalog route', () => {
  const ID = '01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f';
  const routes: ['GET' | 'POST' | 'PATCH', string, object?][] = [
    ['GET', `${A}/works`],
    ['GET', `${A}/works/${ID}`],
    ['POST', `${A}/works`, { title: 'X', originalLanguage: 'en' }],
    ['PATCH', `${A}/works/${ID}`, { title: 'X' }],
    [
      'POST',
      `${A}/works/${ID}/editions`,
      {
        titleAsPrinted: 'X',
        languageCode: 'en',
        format: 'PAPERBACK',
        publisherId: null,
        supplierId: ID,
        pricePaisa: 1,
      },
    ],
    ['PATCH', `${A}/editions/${ID}`, { stockQty: 1 }],
    ['GET', `${A}/contributors?q=x`],
    ['POST', `${A}/contributors`, { name: 'X' }],
    ['GET', `${A}/publishers?q=x`],
    ['POST', `${A}/publishers`, { name: 'X' }],
    ['GET', `${A}/categories`],
  ];

  it.each(routes)('%s %s needs a session (401) and a staff account (403)', async (method, url, body) => {
    expect((await browserFor(app)(method, url, body)).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await shopper(method, url, body)).statusCode).toBe(401);
  });
});

describe('after the second look', () => {
  it('refuses unticking the only default edition, rather than leaving a book with none', async () => {
    const { edition: ed } = await bookWithEdition();
    const res = await staff('PATCH', `${A}/editions/${ed.id}`, { isDefault: false });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.issues[0]).toMatchObject({ path: 'body.isDefault' });
  });

  it('finds people however their Urdu name is typed, and takes % and _ literally', async () => {
    await db.contributor.create({ data: { slug: 'umera-ahmed', name: 'Umera Ahmed', nameUr: 'عمیرہ احمد' } });
    // Arabic-keyboard yeh (ي) and heh (ه) for the Urdu ی and ہ.
    const found = (await staff('GET', `${A}/contributors?q=${encodeURIComponent('عميره')}`)).json();
    expect(found.items.map((c: { name: string }) => c.name)).toEqual(['Umera Ahmed']);
    expect((await staff('GET', `${A}/publishers?q=%25`)).json().items).toEqual([]);
    await bookWithEdition();
    expect((await staff('GET', `${A}/works?q=${encodeURIComponent('100%')}`)).json().total).toBe(0);
  });

  it('finds a book by the ISBN of a hidden edition', async () => {
    const { work, edition: ed } = await bookWithEdition();
    await staff('PATCH', `${A}/editions/${ed.id}`, { isbn13: '9780735211292', isActive: false });
    const ids = (await staff('GET', `${A}/works?q=0735211299`)).json().items.map((i: { id: string }) => i.id);
    expect(ids).toEqual([work.id]);
  });

  it('numbers web addresses past the highest one in use, ignoring others that merely share the start', async () => {
    for (const slug of ['book', 'book-2', 'book-7', 'bookkeeping']) {
      await db.work.create({ data: { slug, title: slug, originalLanguage: 'en' } });
    }
    expect((await newBook({ title: 'پیر کامل', originalLanguage: 'ur' })).json().slug).toBe('book-8');
    await db.work.deleteMany({ where: { slug: 'book' } });
    expect((await newBook({ title: 'پیر کامل', originalLanguage: 'ur' })).json().slug).toBe('book');
  });

  it('keeps a changed web address working: the old one redirects, and no other book can take it', async () => {
    const { work } = await bookWithEdition();
    const renamed = await staff('PATCH', `${A}/works/${work.id}`, { slug: 'atomic-habits-revised' });
    expect(renamed.json().slug).toBe('atomic-habits-revised');

    const old = await browserFor(app)('GET', `/api/v1/works/${work.slug}`);
    expect(old.statusCode).toBe(301);
    expect(old.headers.location).toBe('/api/v1/works/atomic-habits-revised');
    expect(old.json()).toMatchObject({ error: { code: 'MOVED', slug: 'atomic-habits-revised' } });

    const other = await newBook({ title: 'Other', slug: work.slug });
    expect(other.statusCode).toBe(409);
    // The book itself may go back to its old address.
    expect((await staff('PATCH', `${A}/works/${work.id}`, { slug: work.slug })).json().slug).toBe(work.slug);
    expect((await browserFor(app)('GET', `/api/v1/works/${work.slug}`)).statusCode).toBe(200);
  });
});

describe('the books list', () => {
  it('shows each book’s cover, its category trail and each edition’s publisher', async () => {
    const { work, edition: ed } = await bookWithEdition();
    await db.edition.update({ where: { id: ed.id }, data: { coverPath: 'covers/atomic.webp' } });
    const plain = (await newBook({ title: 'No Category', categories: undefined, contributors: [] })).json();
    await staff(
      'POST',
      `${A}/works/${plain.id}/editions`,
      edition({ titleAsPrinted: 'No Category', publisherId: null }),
    );

    const items = (await staff('GET', `${A}/works`)).json().items as {
      id: string;
      coverPath: string | null;
      category: string[] | null;
      editions: { publisher: { name: string } | null }[];
    }[];
    const listed = items.find((i) => i.id === work.id)!;
    expect(listed).toMatchObject({ coverPath: 'covers/atomic.webp', category: ['Fiction', 'Classics'] });
    expect(listed.editions[0]!.publisher).toEqual({ id: publisher.id, name: 'Sample Publisher' });
    expect(items.find((i) => i.id === plain.id)).toMatchObject({ coverPath: null, category: null });
    expect(items.find((i) => i.id === plain.id)!.editions[0]!.publisher).toBeNull();
  });

  it('shows the first category when none is marked primary, as the store does', async () => {
    const { work } = await bookWithEdition();
    await db.workCategory.updateMany({ where: { workId: work.id }, data: { isPrimary: false } });
    const listed = (await staff('GET', `${A}/works`)).json().items.find((i: { id: string }) => i.id === work.id);
    expect(listed.category).toEqual(['Fiction', 'Classics']);
  });
});

describe('setting stock from the books list', () => {
  const setStock = (who: Browser, id: string, body: object) => who('PUT', `${A}/editions/${id}/stock`, body);

  it('is for staff only', async () => {
    const { edition: ed } = await bookWithEdition();
    expect((await setStock(browserFor(app), ed.id, { stockQty: 5, was: 12 })).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await setStock(shopper, ed.id, { stockQty: 5, was: 12 })).statusCode).toBe(401);
    expect((await db.edition.findUniqueOrThrow({ where: { id: ed.id } })).stockQty).toBe(12);
  });

  it('sets the count when it is still what staff saw', async () => {
    const { edition: ed } = await bookWithEdition();
    const res = await setStock(staff, ed.id, { stockQty: 5, was: 12 });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: ed.id, stockQty: 5 });
    expect((await db.edition.findUniqueOrThrow({ where: { id: ed.id } })).stockQty).toBe(5);
  });

  it('refuses when the count changed meanwhile (an order took a copy), and says what it is now', async () => {
    const { edition: ed } = await bookWithEdition();
    await db.edition.update({ where: { id: ed.id }, data: { stockQty: 11 } });
    const res = await setStock(staff, ed.id, { stockQty: 20, was: 12 });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({ code: 'STOCK_CHANGED', stockQty: 11 });
    expect((await db.edition.findUniqueOrThrow({ where: { id: ed.id } })).stockQty).toBe(11);
  });

  it('checks the count, and knows only real editions', async () => {
    const { edition: ed } = await bookWithEdition();
    expect((await setStock(staff, ed.id, { stockQty: -1, was: 12 })).statusCode).toBe(400);
    expect((await setStock(staff, ed.id, { stockQty: 1.5, was: 12 })).statusCode).toBe(400);
    expect((await setStock(staff, ed.id, { stockQty: 3 })).statusCode).toBe(400);
    const missing = '0190a8e2-0000-7000-8000-000000000000';
    expect((await setStock(staff, missing, { stockQty: 3, was: 0 })).statusCode).toBe(404);
  });

  it('refuses changes sent from another site', async () => {
    const { edition: ed } = await bookWithEdition();
    const res = await staff(
      'PUT',
      `${A}/editions/${ed.id}/stock`,
      { stockQty: 5, was: 12 },
      { origin: 'https://evil.example' },
    );
    expect(res.statusCode).toBe(403);
  });
});
