import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type {
  AdminContributor,
  AdminDirectory,
  AdminEdition,
  AdminSupplier,
  AdminWorkList,
} from '@rp/shared/catalog-admin';
import type { ContributorProfile } from '@rp/shared/catalog';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import type { CoverStore } from '../src/catalog/covers';
import { browserFor, enrolledStaff, type Browser, signedUpCustomer } from './session';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const stored = new Map<string, Buffer>();
const covers: CoverStore = {
  put: async (path, body) => void stored.set(path, body),
  remove: async (path) => void stored.delete(path),
};
const app: FastifyInstance = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, covers });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

const A = '/api/v1/admin/catalog';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
/** What the Suppliers page's editor sends besides the name: every detail. */
const DETAILS = { contactName: null, phone: null, email: null, city: null, address: null, notes: null };

let staff: Browser;
let penguin: { id: string };
let tolstoy: { id: string };
let work: { id: string };
let edition: { id: string };

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  stored.clear();
  const fiction = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  penguin = await db.publisher.create({ data: { slug: 'penguin', name: 'Penguin' } });
  tolstoy = await db.contributor.create({ data: { slug: 'leo-tolstoy', name: 'Leo Tolstoy' } });
  work = await db.work.create({
    data: {
      slug: 'war-and-peace',
      title: 'War and Peace',
      originalLanguage: 'ru',
      categories: { create: { categoryId: fiction.id, isPrimary: true } },
      contributors: { create: { contributorId: tolstoy.id, role: 'AUTHOR' } },
    },
  });
  // Added before suppliers were kept: no supplier.
  edition = await db.edition.create({
    data: {
      workId: work.id,
      titleAsPrinted: 'War and Peace',
      languageCode: 'en',
      format: 'PAPERBACK',
      pricePaisa: 200_000,
      stockQty: 3,
      isDefault: true,
      publisherId: penguin.id,
    },
  });
  staff = await enrolledStaff(app, db);
});

const addSupplier = async (body: object) => {
  const res = await staff('POST', `${A}/suppliers`, body);
  expect(res.statusCode).toBe(201);
  return res.json() as AdminSupplier;
};
const newEdition = (extra: object) => ({
  titleAsPrinted: 'War and Peace',
  languageCode: 'ur',
  format: 'HARDCOVER',
  publisherId: null,
  pricePaisa: 150_000,
  ...extra,
});

describe('suppliers', () => {
  it('are added with their details, listed by name, found by name, contact or city, and edited', async () => {
    const liberty = await addSupplier({
      name: ' Liberty Books ',
      contactName: 'Imran',
      phone: '042 3576 1234',
      email: 'orders@liberty.example',
      city: 'Lahore',
      notes: 'Pays on 30 days',
    });
    expect(liberty).toEqual({
      id: expect.any(String),
      name: 'Liberty Books',
      contactName: 'Imran',
      phone: '042 3576 1234',
      email: 'orders@liberty.example',
      city: 'Lahore',
      address: null,
      notes: 'Pays on 30 days',
      publisher: null,
      editionCount: 0,
    });
    // From an edition in the book editor: a name alone.
    await addSupplier({ name: 'anwar importers' });

    const list = (await staff('GET', `${A}/suppliers/list`)).json() as AdminDirectory<AdminSupplier>;
    expect(list.items.map((s) => s.name)).toEqual(['anwar importers', 'Liberty Books']);
    for (const q of ['libert', 'imran', 'lahore']) {
      const found = (await staff('GET', `${A}/suppliers/list?q=${q}`)).json() as AdminDirectory<AdminSupplier>;
      expect(found.items.map((s) => s.name)).toEqual(['Liberty Books']);
    }
    expect((await staff('GET', `${A}/suppliers?q=books`)).json()).toEqual({
      items: [{ id: liberty.id, name: 'Liberty Books' }],
    });
    expect((await staff('GET', `${A}/suppliers/options`)).json().items.map((s: { name: string }) => s.name)).toEqual([
      'anwar importers',
      'Liberty Books',
    ]);

    const edited = await staff('PATCH', `${A}/suppliers/${liberty.id}`, { ...DETAILS, name: 'Liberty Books Ltd' });
    expect(edited.json()).toMatchObject({ name: 'Liberty Books Ltd', contactName: null, city: null, notes: null });
    expect((await staff('GET', `${A}/suppliers/${liberty.id}`)).json()).toMatchObject({ name: 'Liberty Books Ltd' });
  });

  it('have names of their own, whatever the case, and an edit must send every detail', async () => {
    const liberty = await addSupplier({ name: 'Liberty Books' });
    const twin = await staff('POST', `${A}/suppliers`, { name: 'LIBERTY books' });
    expect(twin.statusCode).toBe(409);
    expect(twin.json()).toMatchObject({
      error: { code: 'CONFLICT', issues: [{ path: 'body.name', message: 'Another supplier has this name' }] },
    });
    const other = await addSupplier({ name: 'Paramount' });
    const rename = await staff('PATCH', `${A}/suppliers/${other.id}`, { ...DETAILS, name: 'liberty books' });
    expect(rename.statusCode).toBe(409);
    // Its own name in another case is fine.
    expect(
      (await staff('PATCH', `${A}/suppliers/${liberty.id}`, { ...DETAILS, name: 'LIBERTY BOOKS' })).statusCode,
    ).toBe(200);
    expect((await staff('PATCH', `${A}/suppliers/${liberty.id}`, { name: 'Liberty' })).statusCode).toBe(400);
    expect((await staff('POST', `${A}/suppliers`, { name: 'X', phone: 'ring me' })).statusCode).toBe(400);
  });

  it('are deleted only when no edition names them', async () => {
    const liberty = await addSupplier({ name: 'Liberty Books' });
    await db.edition.update({ where: { id: edition.id }, data: { supplierId: liberty.id } });
    const used = await staff('DELETE', `${A}/suppliers/${liberty.id}`);
    expect(used.statusCode).toBe(409);
    expect(used.json()).toMatchObject({
      error: { message: 'Liberty Books supplies 1 edition. Choose another supplier for it first.' },
    });
    await db.edition.update({ where: { id: edition.id }, data: { supplierId: null } });
    expect((await staff('DELETE', `${A}/suppliers/${liberty.id}`)).statusCode).toBe(200);
    expect(await db.supplier.count()).toBe(0);
  });

  it('can be the publisher itself: made once, from the publisher, or an unattached supplier of the same name', async () => {
    const first = await staff('POST', `${A}/suppliers/from-publisher`, { publisherId: penguin.id });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ id: expect.any(String), name: 'Penguin' });
    const again = await staff('POST', `${A}/suppliers/from-publisher`, { publisherId: penguin.id });
    expect(again.json()).toEqual(first.json());
    expect((await staff('GET', `${A}/suppliers/${first.json().id}`)).json()).toMatchObject({
      publisher: { id: penguin.id, name: 'Penguin' },
    });

    // A supplier typed in before, by the publisher's name: tied to the publisher rather than made twice.
    const ferozsons = await db.publisher.create({ data: { slug: 'ferozsons', name: 'Ferozsons' } });
    const typed = await addSupplier({ name: 'ferozsons' });
    const tied = await staff('POST', `${A}/suppliers/from-publisher`, { publisherId: ferozsons.id });
    expect(tied.json()).toEqual({ id: typed.id, name: 'ferozsons' });
    expect(await db.supplier.count()).toBe(2);

    // That name tied to another publisher (two publishers of one name): staff choose by hand.
    const namesake = await db.publisher.create({ data: { slug: 'penguin-2', name: 'Penguin' } });
    expect((await staff('POST', `${A}/suppliers/from-publisher`, { publisherId: namesake.id })).statusCode).toBe(409);
    const unknown = '0190f1e6-7b5c-7cc0-8000-000000000001';
    expect((await staff('POST', `${A}/suppliers/from-publisher`, { publisherId: unknown })).statusCode).toBe(404);
  });
});

describe("an edition's supplier", () => {
  it('is needed for a new edition, must exist, and shows in the editor', async () => {
    const missing = await staff('POST', `${A}/works/${work.id}/editions`, newEdition({}));
    expect(missing.statusCode).toBe(400);
    expect(missing.json()).toMatchObject({
      error: { code: 'VALIDATION_FAILED', issues: [{ path: 'body.supplierId', message: 'Choose a supplier' }] },
    });
    const unknown = await staff(
      'POST',
      `${A}/works/${work.id}/editions`,
      newEdition({ supplierId: '0190f1e6-7b5c-7cc0-8000-000000000001' }),
    );
    expect(unknown.json()).toMatchObject({
      error: { issues: [{ path: 'body.supplierId', message: 'This supplier does not exist' }] },
    });

    const liberty = await addSupplier({ name: 'Liberty Books' });
    const made = await staff('POST', `${A}/works/${work.id}/editions`, newEdition({ supplierId: liberty.id }));
    expect(made.statusCode).toBe(201);
    expect((made.json() as AdminEdition).supplier).toEqual({ id: liberty.id, name: 'Liberty Books' });
    const editor = (await staff('GET', `${A}/works/${work.id}`)).json() as { editions: AdminEdition[] };
    expect(editor.editions.map((e) => e.supplier?.name ?? null)).toEqual([null, 'Liberty Books']);
  });

  it('is set on an edition that has none, changed, or cleared; the edition otherwise saves without one', async () => {
    const liberty = await addSupplier({ name: 'Liberty Books' });
    const priced = await staff('PATCH', `${A}/editions/${edition.id}`, { pricePaisa: 210_000 });
    expect(priced.json()).toMatchObject({ pricePaisa: 210_000, supplier: null });
    expect((await staff('PATCH', `${A}/editions/${edition.id}`, { supplierId: liberty.id })).json()).toMatchObject({
      supplier: { name: 'Liberty Books' },
    });
    expect((await staff('PATCH', `${A}/editions/${edition.id}`, { supplierId: null })).json()).toMatchObject({
      supplier: null,
    });
  });

  it('narrows the books list to one supplier, or to books with an edition that has none yet', async () => {
    const liberty = await addSupplier({ name: 'Liberty Books' });
    const other = await db.work.create({
      data: {
        slug: 'anna-karenina',
        title: 'Anna Karenina',
        originalLanguage: 'ru',
        editions: {
          create: {
            titleAsPrinted: 'Anna Karenina',
            languageCode: 'en',
            format: 'PAPERBACK',
            pricePaisa: 100_000,
            isDefault: true,
            supplierId: liberty.id,
          },
        },
      },
    });
    const titles = async (query: string) =>
      ((await staff('GET', `${A}/works?${query}`)).json() as AdminWorkList).items.map((w) => w.title);
    expect(await titles(`supplier=${liberty.id}`)).toEqual(['Anna Karenina']);
    expect(await titles('supplier=none')).toEqual(['War and Peace']);
    // With a stock filter, both must hold: Anna Karenina (Liberty) has no copies; War and Peace (none yet) has 3.
    expect(await titles(`supplier=${liberty.id}&stock=out`)).toEqual(['Anna Karenina']);
    expect(await titles(`supplier=${liberty.id}&stock=low`)).toEqual([]);
    expect(await titles('supplier=none&stock=low')).toEqual(['War and Peace']);
    const list = (await staff('GET', `${A}/works?supplier=${liberty.id}`)).json() as AdminWorkList;
    expect(list.items[0]!.editions[0]!.supplier).toEqual({ id: liberty.id, name: 'Liberty Books' });
    expect(other.id).toBeTruthy();
  });

  it('never reaches the store: no route a shopper can call names a supplier or its details', async () => {
    const liberty = await addSupplier({ name: 'Zubair Traders', phone: '0300 7654321', email: 'zubair@example.com' });
    await db.edition.update({ where: { id: edition.id }, data: { supplierId: liberty.id } });
    for (const url of [
      '/api/v1/works/war-and-peace',
      '/api/v1/works',
      '/api/v1/works?q=war',
      '/api/v1/works?author=leo-tolstoy',
      '/api/v1/cards?slugs=war-and-peace',
      '/api/v1/search/suggest?q=war',
      '/api/v1/contributors/leo-tolstoy',
      '/api/v1/contributors',
      '/api/v1/sitemap',
    ]) {
      const res = await app.inject({ url });
      expect(res.statusCode, url).toBe(200);
      expect(res.body, url).not.toMatch(/supplier|Zubair|7654321|zubair@/i);
    }
  });
});

describe("an author's photo and the line under their name", () => {
  const photoUrl = () => `${A}/contributors/${tolstoy.id}/photo`;

  it('are saved by staff and shown on their page, with the languages their books are in', async () => {
    const res = await staff('PUT', photoUrl(), JPEG, { 'content-type': 'image/jpeg' });
    expect(res.statusCode).toBe(200);
    const { photoPath } = res.json() as { photoPath: string };
    expect(photoPath).toMatch(new RegExp(`^authors/${tolstoy.id}/[0-9a-f]{16}\\.jpg$`));
    expect(stored.get(photoPath)).toEqual(JPEG);

    const saved = await staff('PATCH', `${A}/contributors/${tolstoy.id}`, {
      name: 'Leo Tolstoy',
      nameUr: null,
      bio: null,
      tagline: 'Novelist',
      aliases: [],
    });
    expect(saved.json()).toMatchObject({ tagline: 'Novelist', photoPath });

    await db.edition.create({
      data: {
        workId: work.id,
        titleAsPrinted: 'جنگ اور امن',
        languageCode: 'ur',
        format: 'PAPERBACK',
        pricePaisa: 90_000,
      },
    });
    const page = (await app.inject({ url: '/api/v1/contributors/leo-tolstoy' })).json() as ContributorProfile;
    expect(page).toMatchObject({ tagline: 'Novelist', photoPath, languages: ['en', 'ur'] });
  });

  it('replace an earlier photo (removing it from storage), and can go back to initials', async () => {
    const first = (await staff('PUT', photoUrl(), JPEG, { 'content-type': 'image/jpeg' })).json().photoPath;
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50, 1)]);
    const second = (await staff('PUT', photoUrl(), png, { 'content-type': 'image/png' })).json().photoPath;
    expect(second).toMatch(/\.png$/);
    expect(stored.has(first)).toBe(false);
    expect((await staff('DELETE', photoUrl())).json()).toEqual({ photoPath: null });
    expect(stored.size).toBe(0);
    expect((await db.contributor.findUniqueOrThrow({ where: { id: tolstoy.id } })).photoPath).toBeNull();
  });

  it("refuse a file that isn't an image, and someone who doesn't exist", async () => {
    const text = await staff('PUT', photoUrl(), Buffer.from('<svg/>'), { 'content-type': 'application/octet-stream' });
    expect(text.statusCode).toBe(400);
    expect(text.json()).toMatchObject({ error: { code: 'NOT_AN_IMAGE' } });
    const nobody = `${A}/contributors/0190f1e6-7b5c-7cc0-8000-000000000001/photo`;
    expect((await staff('PUT', nobody, JPEG, { 'content-type': 'image/jpeg' })).statusCode).toBe(404);
  });

  it('list the people whose page has no photo or no bio yet', async () => {
    await db.contributor.create({
      data: { slug: 'umera-ahmed', name: 'Umera Ahmed', bio: 'Novelist', photoPath: 'x.jpg' },
    });
    const names = async (missing: string) =>
      (
        (await staff('GET', `${A}/contributors/list?missing=${missing}`)).json() as AdminDirectory<AdminContributor>
      ).items.map((p) => p.name);
    expect(await names('photo')).toEqual(['Leo Tolstoy']);
    expect(await names('bio')).toEqual(['Leo Tolstoy']);
    const all = (await staff('GET', `${A}/contributors/list`)).json() as AdminDirectory<AdminContributor>;
    expect(all.items.find((p) => p.name === 'Umera Ahmed')).toMatchObject({ photoPath: 'x.jpg', tagline: null });
  });
});

describe('access', () => {
  const ID = '0190f1e6-7b5c-7cc0-8000-000000000001';
  const routes: [Parameters<Browser>[0], string, object?][] = [
    ['GET', `${A}/suppliers?q=lib`],
    ['GET', `${A}/suppliers/options`],
    ['GET', `${A}/suppliers/list`],
    ['POST', `${A}/suppliers`, { name: 'X' }],
    ['POST', `${A}/suppliers/from-publisher`, { publisherId: ID }],
    ['GET', `${A}/suppliers/${ID}`],
    ['PATCH', `${A}/suppliers/${ID}`, { ...DETAILS, name: 'X' }],
    ['DELETE', `${A}/suppliers/${ID}`],
    ['DELETE', `${A}/contributors/${ID}/photo`],
  ];

  it.each(routes)('%s %s needs a staff session (401 without one, and for a customer)', async (method, url, body) => {
    expect((await browserFor(app)(method, url, body)).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await shopper(method, url, body)).statusCode).toBe(401);
  });

  it('keeps the photo upload for staff', async () => {
    const url = `${A}/contributors/${tolstoy.id}/photo`;
    expect((await browserFor(app)('PUT', url, JPEG, { 'content-type': 'image/jpeg' })).statusCode).toBe(401);
    expect(stored.size).toBe(0);
  });

  it("answers 404 for a supplier that doesn't exist", async () => {
    expect((await staff('GET', `${A}/suppliers/${ID}`)).statusCode).toBe(404);
    expect((await staff('PATCH', `${A}/suppliers/${ID}`, { ...DETAILS, name: 'X' })).statusCode).toBe(404);
    expect((await staff('DELETE', `${A}/suppliers/${ID}`)).statusCode).toBe(404);
  });
});
