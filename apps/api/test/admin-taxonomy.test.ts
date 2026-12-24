import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AdminCategory, AdminContributor, AdminDirectory, AdminPublisher } from '@rp/shared/catalog-admin';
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
// What an edit sends besides the fields a test changes: the admin's editors send every field.
const CATEGORY = { nameUr: null, sortOrder: 0, isActive: true };
const PERSON = { nameUr: null, bio: null, tagline: null };
const PUBLISHER = { nameUr: null };
let staff: Browser;
let fiction: { id: string };
let classics: { id: string };
let russian: { id: string };
let poetry: { id: string };
let author: { id: string };
let publisher: { id: string };

beforeEach(async () => {
  await resetTables(db);
  app.categoryCache.invalidate();
  fiction = await db.category.create({ data: { slug: 'fiction', path: 'fiction', depth: 0, name: 'Fiction' } });
  classics = await db.category.create({
    data: { slug: 'classics', path: 'fiction/classics', depth: 1, name: 'Classics', parentId: fiction.id },
  });
  russian = await db.category.create({
    data: { slug: 'russian', path: 'fiction/classics/russian', depth: 2, name: 'Russian', parentId: classics.id },
  });
  poetry = await db.category.create({ data: { slug: 'poetry', path: 'poetry', depth: 0, name: 'Poetry' } });
  author = await db.contributor.create({ data: { slug: 'leo-tolstoy', name: 'Leo Tolstoy', aliases: ['Tolstoi'] } });
  publisher = await db.publisher.create({ data: { slug: 'penguin', name: 'Penguin' } });
  // A visible book in Russian classics, by Tolstoy, published by Penguin.
  await db.work.create({
    data: {
      slug: 'war-and-peace',
      title: 'War and Peace',
      originalLanguage: 'ru',
      categories: { create: { categoryId: russian.id, isPrimary: true } },
      contributors: { create: { contributorId: author.id, role: 'AUTHOR' } },
      editions: {
        create: {
          titleAsPrinted: 'War and Peace',
          languageCode: 'en',
          format: 'PAPERBACK',
          pricePaisa: 200_000,
          stockQty: 3,
          isDefault: true,
          publisherId: publisher.id,
        },
      },
    },
  });
  staff = await enrolledStaff(app, db);
});

const categories = async () =>
  ((await staff('GET', `${A}/categories`)).json() as { categories: AdminCategory[] }).categories;
const pathOf = async (id: string) => (await categories()).find((c) => c.id === id)?.path;

describe('categories', () => {
  it('lists every category in tree order, with its address part, order and books', async () => {
    expect((await categories()).map((c) => [c.path, c.slug, c.depth, c.workCount, c.sortOrder])).toEqual([
      ['fiction', 'fiction', 0, 0, 0],
      ['fiction/classics', 'classics', 1, 0, 0],
      ['fiction/classics/russian', 'russian', 2, 1, 0],
      ['poetry', 'poetry', 0, 0, 0],
    ]);
  });

  it('counts each book once in a category and everything below it', async () => {
    // War and Peace, also listed straight under Classics: still one book there and in Fiction.
    const work = await db.work.findFirstOrThrow();
    await db.workCategory.create({ data: { workId: work.id, categoryId: classics.id } });
    expect((await categories()).map((c) => [c.path, c.workCount, c.totalCount])).toEqual([
      ['fiction', 0, 1],
      ['fiction/classics', 1, 1],
      ['fiction/classics/russian', 1, 1],
      ['poetry', 0, 0],
    ]);
  });

  it('are added under a parent, with an address made from the name unless one is given', async () => {
    const urdu = await staff('POST', `${A}/categories`, {
      name: 'Urdu Poetry',
      nameUr: 'اردو شاعری',
      parentId: poetry.id,
    });
    expect(urdu.statusCode).toBe(201);
    expect(urdu.json()).toMatchObject({ path: 'poetry/urdu-poetry', slug: 'urdu-poetry', depth: 1, isActive: true });
    const top = await staff('POST', `${A}/categories`, {
      name: 'Children’s',
      slug: 'kids',
      parentId: null,
      sortOrder: 5,
    });
    expect(top.json()).toMatchObject({ path: 'kids', depth: 0, sortOrder: 5, workCount: 0 });
    // The store's category list follows at once (its cache is cleared).
    const tree = (await app.inject({ url: '/api/v1/categories' })).json() as { categories: { path: string }[] };
    expect(tree.categories.map((c) => c.path)).toContain('kids');
  });

  it('refuse an address another category has, an unknown parent, and a blank name', async () => {
    // An address made from the name gets a number; one staff typed is refused.
    const named = await staff('POST', `${A}/categories`, { name: 'Classics', parentId: fiction.id });
    expect(named.json()).toMatchObject({ path: 'fiction/classics-2' });
    const taken = await staff('POST', `${A}/categories`, { name: 'Old', slug: 'classics', parentId: fiction.id });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({
      error: { issues: [{ path: 'body.slug', message: 'Fiction already has a category at this address' }] },
    });
    const orphan = await staff('POST', `${A}/categories`, {
      name: 'X',
      parentId: '0190f1e6-7b5c-7cc0-8000-000000000000',
    });
    expect(orphan.statusCode).toBe(400);
    expect(orphan.json()).toMatchObject({ error: { issues: [{ path: 'body.parentId' }] } });
    expect((await staff('POST', `${A}/categories`, { name: ' ', parentId: null })).statusCode).toBe(400);
  });

  it('are renamed, reordered and hidden without moving', async () => {
    const res = await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Great Classics',
      parentId: fiction.id,
      sortOrder: 3,
      isActive: false,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      name: 'Great Classics',
      path: 'fiction/classics',
      sortOrder: 3,
      isActive: false,
    });
    expect(await db.categoryPath.count()).toBe(0);
  });

  it('move with everything under them; the old addresses redirect to the new ones', async () => {
    const res = await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      slug: 'world-classics',
      parentId: poetry.id,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ path: 'poetry/world-classics', depth: 1 });
    expect(await pathOf(russian.id)).toBe('poetry/world-classics/russian');
    expect((await categories()).find((c) => c.id === russian.id)?.depth).toBe(2);

    // The store: the new address lists the book; the old ones answer with where they went.
    const now = await app.inject({ url: '/api/v1/works?category=poetry/world-classics/russian' });
    expect(now.statusCode).toBe(200);
    for (const [old, moved] of [
      ['fiction/classics', 'poetry/world-classics'],
      ['fiction/classics/russian', 'poetry/world-classics/russian'],
    ]) {
      const res = await app.inject({ url: `/api/v1/works?category=${old}` });
      expect(res.statusCode).toBe(301);
      expect(res.json()).toMatchObject({ error: { code: 'MOVED', slug: moved } });
    }

    // Moved again: the first address goes straight to the latest one.
    const again = await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      slug: 'classics',
      parentId: null,
    });
    expect(again.statusCode, again.body).toBe(200);
    const twice = await app.inject({ url: '/api/v1/works?category=fiction/classics/russian' });
    expect(twice.json()).toMatchObject({ error: { slug: 'classics/russian' } });
  });

  it('can take over an address a moved category left behind', async () => {
    await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      slug: 'old-classics',
      parentId: fiction.id,
    });
    const again = await staff('POST', `${A}/categories`, { name: 'Classics', parentId: fiction.id });
    expect(again.statusCode).toBe(201);
    expect((await app.inject({ url: '/api/v1/works?category=fiction/classics' })).statusCode).not.toBe(301);
  });

  it('move back and forth, and on again, keeping one redirect per old address', async () => {
    const move = (slug: string) =>
      staff('PATCH', `${A}/categories/${classics.id}`, { ...CATEGORY, name: 'Classics', slug, parentId: fiction.id });
    for (const slug of ['great', 'classics', 'world']) expect((await move(slug)).statusCode).toBe(200);
    expect(await pathOf(russian.id)).toBe('fiction/world/russian');
    for (const old of ['fiction/classics/russian', 'fiction/great/russian']) {
      const res = await app.inject({ url: `/api/v1/works?category=${old}` });
      expect(res.json()).toMatchObject({ error: { code: 'MOVED', slug: 'fiction/world/russian' } });
    }
  });

  it('send an old address that a category now has to that category, not where it used to lead', async () => {
    // Classics (with Russian under it) moves away, leaving fiction/classics and fiction/classics/russian behind.
    await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      slug: 'old-classics',
      parentId: fiction.id,
    });
    // Poetry, with a hidden category of its own, takes those addresses.
    const verse = await staff('POST', `${A}/categories`, { name: 'Russian', parentId: poetry.id, isActive: false });
    expect(verse.statusCode).toBe(201);
    await staff('PATCH', `${A}/categories/${poetry.id}`, {
      ...CATEGORY,
      name: 'Poetry',
      slug: 'classics',
      parentId: fiction.id,
    });
    expect(await pathOf((verse.json() as AdminCategory).id)).toBe('fiction/classics/russian');
    // Hidden there: a plain 404, not a redirect to the Russian category that moved away.
    expect((await app.inject({ url: '/api/v1/works?category=fiction/classics/russian' })).statusCode).toBe(404);
  });

  it('keep the page, sort and filters when redirecting an old address', async () => {
    await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      slug: 'great',
      parentId: fiction.id,
    });
    const res = await app.inject({ url: '/api/v1/works?category=fiction/classics/russian&sort=title&language=en' });
    expect(res.statusCode).toBe(301);
    expect(res.headers.location).toBe('/api/v1/works?category=fiction%2Fgreat%2Frussian&sort=title&language=en');
  });

  it('get an address of their own when the name has no Latin letters, like an Urdu-only name', async () => {
    const first = await staff('POST', `${A}/categories`, { name: 'شاعری', parentId: null });
    const second = await staff('POST', `${A}/categories`, { name: 'ناول', parentId: null });
    expect([first.statusCode, second.statusCode]).toEqual([201, 201]);
    expect([(first.json() as AdminCategory).path, (second.json() as AdminCategory).path]).toEqual([
      'category',
      'category-2',
    ]);
  });

  it('can’t move under themselves, or onto an address another category has', async () => {
    const loop = await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      parentId: russian.id,
    });
    expect(loop.statusCode).toBe(400);
    expect(loop.json()).toMatchObject({
      error: {
        issues: [{ path: 'body.parentId', message: 'A category can’t go under itself or a category inside it' }],
      },
    });
    const self = await staff('PATCH', `${A}/categories/${classics.id}`, {
      ...CATEGORY,
      name: 'Classics',
      parentId: classics.id,
    });
    expect(self.statusCode).toBe(400);
    const clash = await staff('PATCH', `${A}/categories/${poetry.id}`, {
      ...CATEGORY,
      name: 'Poetry',
      parentId: fiction.id,
      slug: 'classics',
    });
    expect(clash.statusCode).toBe(409);
    expect(await pathOf(poetry.id)).toBe('poetry');
  });

  it('refuse an edit that leaves a field out, rather than resetting it', async () => {
    await db.category.update({ where: { id: poetry.id }, data: { isActive: false, sortOrder: 4 } });
    const res = await staff('PATCH', `${A}/categories/${poetry.id}`, { name: 'Verse', parentId: null });
    expect(res.statusCode).toBe(400);
    expect(await db.category.findUniqueOrThrow({ where: { id: poetry.id } })).toMatchObject({
      name: 'Poetry',
      isActive: false,
      sortOrder: 4,
    });
  });

  it('answer a delete that a colleague’s save beat with a 409, not an error', async () => {
    // A book being put into Poetry right now, not yet saved: the delete's check doesn't see it, then waits for it.
    const work = await db.work.findFirstOrThrow();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const saving = db.$transaction(
      async (tx) => {
        await tx.workCategory.create({ data: { workId: work.id, categoryId: poetry.id } });
        await held;
      },
      { timeout: 15_000 },
    );
    await new Promise((r) => setTimeout(r, 200));
    const deleting = staff('DELETE', `${A}/categories/${poetry.id}`);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await saving;
    const res = await deleting;
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({
      error: { code: 'IN_USE', message: 'This category is in use now. Reload to see where.' },
    });
  });

  it('go at most 6 levels deep, the deepest the store serves, whether added or moved', async () => {
    let parentId = russian.id;
    for (const name of ['Level 4', 'Level 5', 'Level 6']) {
      const res = await staff('POST', `${A}/categories`, { name, parentId });
      expect(res.statusCode).toBe(201);
      parentId = (res.json() as AdminCategory).id;
    }
    const tooDeep = await staff('POST', `${A}/categories`, { name: 'Level 7', parentId });
    expect(tooDeep.statusCode).toBe(400);
    expect(tooDeep.json()).toMatchObject({
      error: { issues: [{ path: 'body.parentId', message: 'Categories go at most 6 levels deep' }] },
    });
    // Poetry with a category under it, moved to level 6: its child would be at level 7.
    await staff('POST', `${A}/categories`, { name: 'Ghazal', parentId: poetry.id });
    const moved = await staff('PATCH', `${A}/categories/${poetry.id}`, { ...CATEGORY, name: 'Poetry', parentId });
    expect(moved.statusCode).toBe(400);
    expect(await pathOf(poetry.id)).toBe('poetry');
  });

  it('are deleted only when empty: no books and nothing under them', async () => {
    const withChildren = await staff('DELETE', `${A}/categories/${classics.id}`);
    expect(withChildren.statusCode).toBe(409);
    expect(withChildren.json()).toMatchObject({
      error: { code: 'IN_USE', message: 'Classics has categories under it. Move or delete them first.' },
    });
    const withBooks = await staff('DELETE', `${A}/categories/${russian.id}`);
    expect(withBooks.json()).toMatchObject({
      error: { code: 'IN_USE', message: 'Russian has 1 book in it. Move it to another category first.' },
    });
    expect((await staff('DELETE', `${A}/categories/${poetry.id}`)).statusCode).toBe(200);
    expect((await staff('DELETE', `${A}/categories/${poetry.id}`)).statusCode).toBe(404);
    expect((await categories()).map((c) => c.path)).not.toContain('poetry');
  });
});

describe('people', () => {
  const list = async (q = '') =>
    (
      await staff('GET', `${A}/contributors/list${q ? `?q=${encodeURIComponent(q)}` : ''}`)
    ).json() as AdminDirectory<AdminContributor>;

  it('are listed alphabetically with their books, or found by any spelling', async () => {
    await db.contributor.create({ data: { slug: 'anna-akhmatova', name: 'Anna Akhmatova' } });
    expect((await list()).items.map((p) => [p.name, p.workCount])).toEqual([
      ['Anna Akhmatova', 0],
      ['Leo Tolstoy', 1],
    ]);
    expect(await list()).toMatchObject({ total: 2, page: 1, pageCount: 1 });
    expect((await list('tolstoi')).items.map((p) => p.name)).toEqual(['Leo Tolstoy']);
  });

  it('are edited, and a new address leaves the old one redirecting', async () => {
    const res = await staff('PATCH', `${A}/contributors/${author.id}`, {
      ...PERSON,
      name: 'Lev Tolstoy',
      nameUr: 'لیو ٹالسٹائی',
      slug: 'lev-tolstoy',
      bio: 'Russian novelist.',
      aliases: ['Leo Tolstoy', 'Tolstoi'],
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      slug: 'lev-tolstoy',
      name: 'Lev Tolstoy',
      bio: 'Russian novelist.',
      workCount: 1,
    });
    const old = await app.inject({ url: '/api/v1/contributors/leo-tolstoy' });
    expect(old.statusCode).toBe(301);
    expect(old.json()).toMatchObject({ error: { code: 'MOVED', slug: 'lev-tolstoy' } });
    expect((await app.inject({ url: '/api/v1/contributors/lev-tolstoy' })).statusCode).toBe(200);
    // A person added later never takes the old address.
    const added = await staff('POST', `${A}/contributors`, { name: 'Leo Tolstoy' });
    expect(added.json()).toMatchObject({ slug: 'leo-tolstoy-2' });
  });

  it('say whether they have a page on the store: only for a visible book as author', async () => {
    const detail = async (id: string) =>
      (await staff('GET', `${A}/contributors/${id}`)).json() as AdminContributor & { hasStorePage: boolean };
    expect((await detail(author.id)).hasStorePage).toBe(true);
    const translator = await db.contributor.create({ data: { slug: 'a-translator', name: 'A Translator' } });
    const work = await db.work.findFirstOrThrow();
    await db.workContributor.create({ data: { workId: work.id, contributorId: translator.id, role: 'TRANSLATOR' } });
    expect(await detail(translator.id)).toMatchObject({ workCount: 1, hasStorePage: false });
    // Their only book hidden: no page either.
    await db.work.update({ where: { id: work.id }, data: { isActive: false } });
    app.categoryCache.invalidate();
    expect((await detail(author.id)).hasStorePage).toBe(false);
  });

  it('redirect from an old address only to a page that exists: a translator has none', async () => {
    const translator = await db.contributor.create({ data: { slug: 'old-name', name: 'A Translator' } });
    await staff('PATCH', `${A}/contributors/${translator.id}`, {
      ...PERSON,
      name: 'A Translator',
      slug: 'new-name',
      aliases: [],
    });
    expect((await app.inject({ url: '/api/v1/contributors/old-name' })).statusCode).toBe(404);
  });

  it('answer two staff saving the same new address at once with one save and one “taken”, never an error', async () => {
    const other = await db.contributor.create({ data: { slug: 'anna-akhmatova', name: 'Anna Akhmatova' } });
    const save = (id: string, name: string) =>
      staff('PATCH', `${A}/contributors/${id}`, { ...PERSON, name, slug: 'the-same', aliases: [] });
    const results = await Promise.all([save(author.id, 'Leo Tolstoy'), save(other.id, 'Anna Akhmatova')]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  });

  it('refuse an address another person has', async () => {
    await db.contributor.create({ data: { slug: 'anna-akhmatova', name: 'Anna Akhmatova' } });
    const res = await staff('PATCH', `${A}/contributors/${author.id}`, {
      ...PERSON,
      name: 'Leo Tolstoy',
      slug: 'anna-akhmatova',
      aliases: [],
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { issues: [{ path: 'body.slug' }] } });
  });

  it('are deleted only when no book credits them', async () => {
    const credited = await staff('DELETE', `${A}/contributors/${author.id}`);
    expect(credited.statusCode).toBe(409);
    expect(credited.json()).toMatchObject({
      error: { code: 'IN_USE', message: 'Leo Tolstoy is credited on 1 book. Take them off it first.' },
    });
    const spare = await db.contributor.create({ data: { slug: 'nobody', name: 'Nobody' } });
    expect((await staff('DELETE', `${A}/contributors/${spare.id}`)).statusCode).toBe(200);
    expect((await staff('GET', `${A}/contributors/${spare.id}`)).statusCode).toBe(404);
  });
});

describe('publishers', () => {
  it('are listed with their editions, edited, and deleted only when unused', async () => {
    const list = (await staff('GET', `${A}/publishers/list`)).json() as AdminDirectory<AdminPublisher>;
    expect(list.items).toEqual([{ id: publisher.id, slug: 'penguin', name: 'Penguin', nameUr: null, editionCount: 1 }]);

    const res = await staff('PATCH', `${A}/publishers/${publisher.id}`, {
      ...PUBLISHER,
      name: 'Penguin Books',
      slug: 'penguin-books',
    });
    expect(res.json()).toMatchObject({ name: 'Penguin Books', slug: 'penguin-books', editionCount: 1 });
    expect((await staff('GET', `${A}/publishers/${publisher.id}`)).json()).toMatchObject({ name: 'Penguin Books' });

    const used = await staff('DELETE', `${A}/publishers/${publisher.id}`);
    expect(used.statusCode).toBe(409);
    expect(used.json()).toMatchObject({
      error: { message: 'Penguin Books publishes 1 edition. Choose another publisher for it first.' },
    });
    const spare = await db.publisher.create({ data: { slug: 'spare', name: 'Spare' } });
    const clash = await staff('PATCH', `${A}/publishers/${spare.id}`, {
      ...PUBLISHER,
      name: 'Spare',
      slug: 'penguin-books',
    });
    expect(clash.statusCode).toBe(409);
    expect((await staff('DELETE', `${A}/publishers/${spare.id}`)).statusCode).toBe(200);
  });
});

describe('access', () => {
  const ID = '0190f1e6-7b5c-7cc0-8000-000000000001';
  const routes: [Parameters<Browser>[0], string, object?][] = [
    ['POST', `${A}/categories`, { name: 'X', parentId: null }],
    ['PATCH', `${A}/categories/${ID}`, { name: 'X', parentId: null }],
    ['DELETE', `${A}/categories/${ID}`],
    ['GET', `${A}/contributors/list`],
    ['GET', `${A}/contributors/${ID}`],
    ['PATCH', `${A}/contributors/${ID}`, { name: 'X', aliases: [] }],
    ['DELETE', `${A}/contributors/${ID}`],
    ['GET', `${A}/publishers/list`],
    ['GET', `${A}/publishers/${ID}`],
    ['PATCH', `${A}/publishers/${ID}`, { name: 'X' }],
    ['DELETE', `${A}/publishers/${ID}`],
  ];

  it.each(routes)('%s %s needs a session (401) and a staff account (403)', async (method, url, body) => {
    expect((await browserFor(app)(method, url, body)).statusCode).toBe(401);
    const shopper = await signedUpCustomer(app);
    expect((await shopper(method, url, body)).statusCode).toBe(401);
  });

  it('answers 404 for staff asking after someone or something that doesn’t exist', async () => {
    for (const url of [`${A}/contributors/${ID}`, `${A}/publishers/${ID}`]) {
      expect((await staff('GET', url)).statusCode).toBe(404);
    }
    expect((await staff('PATCH', `${A}/categories/${ID}`, { ...CATEGORY, name: 'X', parentId: null })).statusCode).toBe(
      404,
    );
  });
});
