import type { PrismaClient } from '@rp/db';
import { resetTables } from '@rp/db/testing';

/**
 * A small catalog with one example of each case the catalog API must handle. Dates set the "newest" order:
 * thriller (newest), peer-e-kamil, atomic-habits-urdu, atomic-habits (oldest).
 */
export async function loadCatalogFixtures(db: PrismaClient) {
  await resetTables(db);

  const cat = (slug: string, name: string, parent?: { id: string; path: string; depth: number }, extra: object = {}) =>
    db.category.create({
      data: {
        slug,
        name,
        path: parent ? `${parent.path}/${slug}` : slug,
        depth: parent ? parent.depth + 1 : 0,
        parentId: parent?.id ?? null,
        ...extra,
      },
    });
  const fiction = await cat('fiction', 'Fiction', undefined, { sortOrder: 0 });
  const classics = await cat('classics', 'Classics', fiction, { sortOrder: 0 });
  const thrillers = await cat('thrillers', 'Thrillers', fiction, { sortOrder: 1 });
  const urdu = await cat('urdu-books', 'Urdu books', undefined, { nameUr: 'اردو کتب', sortOrder: 1 });
  const novels = await cat('novels', 'Novels', urdu);
  const hidden = await cat('hidden', 'Hidden', undefined, { isActive: false, sortOrder: 2 });

  const pub = (slug: string, name: string) => db.publisher.create({ data: { slug, name } });
  const pa = await pub('pub-a', 'Publisher A');
  const pb = await pub('pub-b', 'Publisher B');
  const pu = await pub('pub-urdu', 'Urdu Publisher');

  const person = (slug: string, name: string) => db.contributor.create({ data: { slug, name } });
  const clear = await person('james-clear', 'James Clear');
  const umera = await db.contributor.create({
    data: { slug: 'umera-ahmed', name: 'Umera Ahmed', nameUr: 'عمیرہ احمد', aliases: ['Umaira Ahmad'] },
  });
  const translator = await person('translator-x', 'Translator X');

  let day = 0;
  const work = async (slug: string, title: string, lang: string, cats: [string, boolean][], extra: object = {}) => {
    const w = await db.work.create({
      data: { slug, title, originalLanguage: lang, createdAt: new Date(Date.UTC(2026, 0, ++day)), ...extra },
    });
    for (const [categoryId, isPrimary] of cats)
      await db.workCategory.create({ data: { workId: w.id, categoryId, isPrimary } });
    return w;
  };
  const edition = (workId: string, data: object) =>
    db.edition.create({
      data: { workId, titleAsPrinted: 'x', languageCode: 'en', format: 'PAPERBACK', pricePaisa: 100_000, ...data },
    });

  const atomic = await work('atomic-habits', 'Atomic Habits', 'en', [[classics.id, true]]);
  await db.workContributor.create({ data: { workId: atomic.id, contributorId: clear.id, role: 'AUTHOR' } });
  const e1 = await edition(atomic.id, {
    titleAsPrinted: 'Atomic Habits',
    publisherId: pa.id,
    pricePaisa: 146_000,
    salePricePaisa: 109_500,
    stockQty: 5,
    isDefault: true,
  });
  const e2 = await edition(atomic.id, {
    isbn13: '9780735211292',
    titleAsPrinted: 'Atomic Habits',
    publisherId: pb.id,
    pricePaisa: 89_500,
    stockQty: 0,
    supply: 'STOCKED',
  });
  const e3 = await edition(atomic.id, {
    titleAsPrinted: 'Atomic Habits',
    format: 'HARDCOVER',
    publisherId: pa.id,
    pricePaisa: 320_000,
    stockQty: 0,
    supply: 'ON_ORDER',
    etaDays: 21,
  });

  const atomicUr = await work('atomic-habits-urdu', 'Atomic Habits (Urdu)', 'ur', [[novels.id, true]], {
    titleUr: 'ایٹمی عادتیں',
    originalWorkId: atomic.id,
    relationType: 'TRANSLATION',
  });
  await db.workContributor.create({ data: { workId: atomicUr.id, contributorId: clear.id, role: 'AUTHOR' } });
  const e4 = await edition(atomicUr.id, {
    titleAsPrinted: 'Atomic Habits',
    titleAsPrintedUr: 'ایٹمی عادتیں',
    languageCode: 'ur',
    publisherId: pu.id,
    pricePaisa: 85_000,
    stockQty: 3,
    isDefault: true,
  });
  await db.editionContributor.create({ data: { editionId: e4.id, contributorId: translator.id, role: 'TRANSLATOR' } });

  const peer = await work(
    'peer-e-kamil',
    'Peer-e-Kamil',
    'ur',
    [
      [novels.id, true],
      [classics.id, false],
    ],
    { titleUr: 'پیرِ کامل' },
  );
  await db.workContributor.create({ data: { workId: peer.id, contributorId: umera.id, role: 'AUTHOR' } });
  const e5 = await edition(peer.id, {
    languageCode: 'ur',
    publisherId: pu.id,
    pricePaisa: 120_000,
    stockQty: 0,
    supply: 'PREORDER',
    releaseDate: new Date('2027-02-01'),
    isDefault: true,
  });

  const thriller = await work('the-thriller', 'The Thriller', 'en', [[thrillers.id, true]]);
  const e6 = await edition(thriller.id, {
    publisherId: pa.id,
    pricePaisa: 150_000,
    stockQty: 0,
    supply: 'OUT_OF_PRINT',
    isDefault: true,
  });

  const inactive = await work('inactive-book', 'Inactive Book', 'en', [[classics.id, true]], { isActive: false });
  await edition(inactive.id, { stockQty: 9, isDefault: true });
  const noEditions = await work('no-live-editions', 'No Live Editions', 'en', [[thrillers.id, true]]);
  await edition(noEditions.id, { stockQty: 9, isDefault: true, isActive: false });
  const hiddenOnly = await work('hidden-only', 'Hidden Only', 'en', [[hidden.id, true]]);
  await edition(hiddenOnly.id, { stockQty: 9, isDefault: true });

  const series = await db.series.create({ data: { slug: 'habits', name: 'Habits' } });
  await db.seriesWork.create({ data: { seriesId: series.id, workId: atomic.id, position: 1 } });

  // Bestselling: five confirmed copies of Peer-e-Kamil. Fifty copies of The Thriller sit in an unconfirmed COD
  // order, which must not count (anyone could place such orders to push a title up).
  const sale = async (
    status: 'CONFIRMED' | 'PENDING_CONFIRMATION',
    editionId: string,
    quantity: number,
    fulfilmentStatus: 'UNFULFILLED' | 'RETURNED_TO_ORIGIN' = 'UNFULFILLED',
    extra: { paymentStatus?: 'REFUNDED'; placedAt?: Date } = {},
  ) => {
    const total = 100_000 * quantity;
    const order = await db.order.create({
      data: {
        customerName: 'T',
        phone: '+923001234567',
        shipCity: 'Lahore',
        shipArea: 'A',
        shipLine1: 'B',
        paymentMethod: 'COD',
        status,
        fulfilmentStatus,
        ...extra,
        subtotalPaisa: total,
        shippingPaisa: 0,
        totalPaisa: total,
      },
    });
    await db.orderItem.create({
      data: {
        orderId: order.id,
        editionId,
        title: 'x',
        formatLabel: 'Paperback',
        unitPricePaisa: 100_000,
        quantity,
        lineTotalPaisa: total,
      },
    });
  };
  await sale('CONFIRMED', e5.id, 5);
  await sale('PENDING_CONFIRMATION', e6.id, 50);
  // Confirmed on the phone, then refused at the door: also must not count.
  await sale('CONFIRMED', e6.id, 50, 'RETURNED_TO_ORIGIN');
  // Refunded, and older than 90 days: neither counts.
  await sale('CONFIRMED', e6.id, 50, 'UNFULFILLED', { paymentStatus: 'REFUNDED' });
  await sale('CONFIRMED', e6.id, 50, 'UNFULFILLED', { placedAt: new Date(Date.now() - 100 * 86_400_000) });

  return { editions: { e1, e2, e3, e4, e5, e6 }, categories: { hidden, classics, thrillers } };
}
