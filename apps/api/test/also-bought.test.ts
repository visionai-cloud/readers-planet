import { createPrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';
import type { AlsoBought, AlsoLike } from '@rp/shared/catalog';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { TEST_AUTH } from './test-env';

// Readers also bought (book page), Often bought together (the Added sheet) and Readers also like (author page): from
// counted sales only, and only once two different customers made the pairing.

const db = createPrismaClient(inject('databaseUrl'));
const app = buildApp({ db, logLevel: 'silent', version: 'test', auth: TEST_AUTH });
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

// Fixed ids: the API keeps the visible categories for a minute, across these tests' resets.
const shelf = '01940000-0000-7000-8000-000000000001';
const hiddenShelf = '01940000-0000-7000-8000-000000000002';
const editions = new Map<string, string>();
const works = new Map<string, string>();

beforeEach(async () => {
  await resetTables(db);
  editions.clear();
  works.clear();
  await db.category.create({ data: { id: shelf, slug: 'shelf', path: 'shelf', depth: 0, name: 'Shelf' } });
  await db.category.create({
    data: { id: hiddenShelf, slug: 'hidden', path: 'hidden', depth: 0, name: 'Hidden', isActive: false },
  });
});

const person = async (slug: string, name: string) => (await db.contributor.create({ data: { slug, name } })).id;

/** A book with one paperback edition, in stock unless said otherwise. */
async function book(
  slug: string,
  o: {
    author?: string;
    category?: string;
    stockQty?: number;
    isActive?: boolean;
    translationOf?: string;
  } = {},
) {
  const work = await db.work.create({
    data: {
      slug,
      title: slug.replace(/-/g, ' '),
      originalLanguage: 'en',
      isActive: o.isActive ?? true,
      ...(o.translationOf ? { originalWorkId: works.get(o.translationOf)!, relationType: 'TRANSLATION' as const } : {}),
    },
  });
  works.set(slug, work.id);
  await db.workCategory.create({ data: { workId: work.id, categoryId: o.category ?? shelf, isPrimary: true } });
  if (o.author) await db.workContributor.create({ data: { workId: work.id, contributorId: o.author, role: 'AUTHOR' } });
  const edition = await db.edition.create({
    data: {
      workId: work.id,
      titleAsPrinted: work.title,
      languageCode: 'en',
      format: 'PAPERBACK',
      pricePaisa: 100_000,
      stockQty: o.stockQty ?? 5,
      isDefault: true,
    },
  });
  editions.set(slug, edition.id);
}

/** One order from a number, as it stands now: confirmed with the customer unless said otherwise. */
async function bought(
  phone: string,
  slugs: string[],
  o: {
    status?: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
    fulfilmentStatus?: 'DELIVERED' | 'RETURNED_TO_ORIGIN';
    paymentStatus?: 'PAID' | 'REFUNDED';
    placedAt?: string;
  } = {},
) {
  const total = 100_000 * slugs.length;
  const order = await db.order.create({
    data: {
      customerName: 'Reader',
      phone,
      shipCity: 'Lahore',
      shipArea: 'Gulberg III',
      shipLine1: 'House 12',
      paymentMethod: 'COD',
      status: o.status ?? 'CONFIRMED',
      ...(o.fulfilmentStatus ? { fulfilmentStatus: o.fulfilmentStatus } : {}),
      ...(o.paymentStatus ? { paymentStatus: o.paymentStatus } : {}),
      ...(o.placedAt ? { placedAt: new Date(o.placedAt) } : {}),
      subtotalPaisa: total,
      shippingPaisa: 0,
      totalPaisa: total,
    },
  });
  for (const slug of slugs) {
    await db.orderItem.create({
      data: {
        orderId: order.id,
        editionId: editions.get(slug)!,
        title: slug,
        formatLabel: 'Paperback',
        unitPricePaisa: 100_000,
        quantity: 1,
        lineTotalPaisa: 100_000,
      },
    });
  }
}

const alsoBought = async (slug: string) => {
  const res = await app.inject({ url: `/api/v1/works/${slug}/also-bought` });
  expect(res.statusCode).toBe(200);
  const body = res.json() as AlsoBought;
  return { alsoBought: body.alsoBought.map((w) => w.slug), together: body.together.map((w) => w.slug) };
};

describe('GET /api/v1/works/:slug/also-bought', () => {
  it('shows what two or more of this book’s customers bought too, most customers first', async () => {
    for (const slug of ['atomic', 'deep-work', 'ikigai', 'only-one']) await book(slug);
    // Ikigai: three customers, each in the same order as Atomic.
    await bought('+923001110001', ['atomic', 'ikigai']);
    await bought('+923001110002', ['atomic', 'ikigai']);
    await bought('+923001110003', ['ikigai', 'atomic']);
    // Deep Work: two customers, one of them in a later order of their own.
    await bought('+923001110004', ['atomic', 'deep-work']);
    await bought('+923001110005', ['atomic'], { placedAt: '2026-12-01T10:00:00Z' });
    await bought('+923001110005', ['deep-work'], { placedAt: '2026-12-10T10:00:00Z' });
    // One customer only, however many times: never shown, so no one's basket can be read off the page.
    for (const day of ['01', '02', '03'])
      await bought('+923001110006', ['atomic', 'only-one'], { placedAt: `2026-12-${day}T10:00:00Z` });

    expect(await alsoBought('atomic')).toEqual({
      alsoBought: ['ikigai', 'deep-work'],
      // Deep Work shared an order with Atomic once only.
      together: ['ikigai'],
    });
    // The same pairings, seen from the other book.
    expect((await alsoBought('deep-work')).alsoBought).toEqual(['atomic']);
  });

  it('counts confirmed and completed sales only: not unconfirmed, cancelled, refused or refunded orders', async () => {
    for (const slug of ['atomic', 'kept', 'unconfirmed', 'cancelled', 'refused', 'refunded']) await book(slug);
    for (const phone of ['+923001110001', '+923001110002']) {
      await bought(phone, ['atomic', 'kept'], {
        status: 'COMPLETED',
        fulfilmentStatus: 'DELIVERED',
        paymentStatus: 'PAID',
      });
      await bought(phone, ['atomic', 'unconfirmed'], { status: 'PENDING_CONFIRMATION' });
      await bought(phone, ['atomic', 'cancelled'], { status: 'CANCELLED' });
      // A parcel that came back closes its order (admin-orders.ts returnOrder).
      await bought(phone, ['atomic', 'refused'], { status: 'CANCELLED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' });
      await bought(phone, ['atomic', 'refunded'], { paymentStatus: 'REFUNDED' });
    }
    expect(await alsoBought('atomic')).toEqual({ alsoBought: ['kept'], together: ['kept'] });
  });

  it('leaves out books shoppers can’t see, and the book’s own translations (its page lists them already)', async () => {
    await book('atomic');
    await book('atomic-urdu', { translationOf: 'atomic' });
    await book('atomic-sindhi', { translationOf: 'atomic' });
    await book('hidden-shelf-book', { category: hiddenShelf });
    await book('switched-off', { isActive: false });
    await book('shown');
    for (const phone of ['+923001110001', '+923001110002']) {
      await bought(phone, ['atomic', 'atomic-urdu', 'atomic-sindhi', 'hidden-shelf-book', 'switched-off', 'shown']);
    }
    expect(await alsoBought('atomic')).toEqual({ alsoBought: ['shown'], together: ['shown'] });
    // From a translation: neither the original nor its sister translation.
    expect(await alsoBought('atomic-urdu')).toEqual({ alsoBought: ['shown'], together: ['shown'] });
  });

  it('offers only books that can be ordered now beside the cart, at most three', async () => {
    for (const slug of ['atomic', 'one', 'two', 'three', 'four']) await book(slug);
    await book('sold-out', { stockQty: 0 });
    for (const phone of ['+923001110001', '+923001110002']) {
      await bought(phone, ['atomic', 'sold-out', 'one', 'two', 'three', 'four']);
    }
    const { alsoBought: shelfBooks, together } = await alsoBought('atomic');
    expect(shelfBooks).toHaveLength(5);
    expect(shelfBooks).toContain('sold-out');
    expect(together).toHaveLength(3);
    expect(together).not.toContain('sold-out');
  });

  it('is empty before any pairing is made, and 404 for a book that doesn’t exist', async () => {
    await book('atomic');
    expect(await alsoBought('atomic')).toEqual({ alsoBought: [], together: [] });
    expect((await app.inject({ url: '/api/v1/works/no-such-book/also-bought' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/works/NOT_A_SLUG/also-bought' })).statusCode).toBe(400);
  });
});

describe('GET /api/v1/contributors/:slug/also-like', () => {
  const alsoLike = async (slug: string) => {
    const res = await app.inject({ url: `/api/v1/contributors/${slug}/also-like` });
    expect(res.statusCode).toBe(200);
    return (res.json() as AlsoLike).authors.map((a) => a.slug);
  };

  it('shows the authors two or more of this author’s readers bought too, most readers first', async () => {
    const umera = await person('umera-ahmed', 'Umera Ahmed');
    const nimra = await person('nimra-ahmed', 'Nimra Ahmed');
    const bano = await person('bano-qudsia', 'Bano Qudsia');
    const once = await person('read-once', 'Read Once');
    const unseen = await person('unseen', 'Unseen');
    await book('peer-e-kamil', { author: umera });
    await book('aab-e-hayat', { author: umera });
    await book('namal', { author: nimra });
    await book('raja-gidh', { author: bano });
    await book('once', { author: once });
    await book('unseen-book', { author: unseen, category: hiddenShelf });
    // Bano Qudsia: three of Umera Ahmed's readers. Nimra Ahmed: two, across their orders.
    await bought('+923001110001', ['peer-e-kamil', 'raja-gidh', 'namal']);
    await bought('+923001110002', ['aab-e-hayat']);
    await bought('+923001110002', ['raja-gidh', 'unseen-book']);
    await bought('+923001110003', ['peer-e-kamil', 'raja-gidh', 'namal', 'once', 'unseen-book']);

    expect(await alsoLike('umera-ahmed')).toEqual(['bano-qudsia', 'nimra-ahmed']);
    const body = (await app.inject({ url: '/api/v1/contributors/nimra-ahmed/also-like' })).json() as AlsoLike;
    expect(body.authors).toEqual([
      { slug: 'bano-qudsia', name: 'Bano Qudsia', nameUr: null, photoPath: null },
      // As many readers, as lately: by name.
      { slug: 'umera-ahmed', name: 'Umera Ahmed', nameUr: null, photoPath: null },
    ]);
  });

  it('is 404 for someone with no author page', async () => {
    const translator = await person('translator-x', 'Translator X');
    await book('atomic');
    await db.workContributor.create({
      data: { workId: works.get('atomic')!, contributorId: translator, role: 'TRANSLATOR' },
    });
    expect((await app.inject({ url: '/api/v1/contributors/translator-x/also-like' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/v1/contributors/nobody/also-like' })).statusCode).toBe(404);
  });
});
