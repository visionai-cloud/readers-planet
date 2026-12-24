import { execFileSync } from 'node:child_process';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { createPrismaClient, type PrismaClient } from '../src/index';
import { resetTables } from './test-db';

const db: PrismaClient = createPrismaClient(inject('databaseUrl'));
afterAll(() => db.$disconnect());

// Every test starts from empty tables in this run's own database (see global-setup).
beforeEach(() => resetTables(db));

let n = 0;
const work = (extra: object = {}) =>
  db.work.create({ data: { slug: `work-${++n}`, title: `Work ${n}`, originalLanguage: 'en', ...extra } });
const edition = (workId: string, extra: object = {}) =>
  db.edition.create({
    data: { workId, titleAsPrinted: 'Edition', languageCode: 'en', format: 'PAPERBACK', pricePaisa: 109_500, ...extra },
  });
const category = (slug: string) => db.category.create({ data: { slug, path: slug, depth: 0, name: slug } });
const orderData = (extra: object = {}) => ({
  customerName: 'Test Customer',
  phone: '+923001234567',
  shipCity: 'Lahore',
  shipArea: 'Johar Town',
  shipLine1: 'House 1',
  paymentMethod: 'COD' as const,
  subtotalPaisa: 200_000,
  shippingPaisa: 25_000,
  discountPaisa: 5_000,
  totalPaisa: 220_000,
  ...extra,
});

describe('database safety', () => {
  it('enables row-level security on every table, so the Supabase Data API exposes nothing', async () => {
    const open = await db.$queryRaw<{ relname: string }[]>`
      SELECT c.relname FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
      WHERE ns.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity`;
    expect(open).toEqual([]);
  });
});

describe('catalog rules', () => {
  it('rejects negative prices and stock', async () => {
    const w = await work();
    await expect(edition(w.id, { pricePaisa: -1 })).rejects.toThrow();
    await expect(edition(w.id, { stockQty: -1 })).rejects.toThrow();
  });

  it('requires a sale price to be below the normal price', async () => {
    const w = await work();
    await expect(edition(w.id, { salePricePaisa: 109_500 })).rejects.toThrow();
    await expect(edition(w.id, { salePricePaisa: 99_500 })).resolves.toBeTruthy();
  });

  it('allows only one default edition per work', async () => {
    const w = await work();
    await edition(w.id, { isDefault: true });
    await edition(w.id, { isDefault: false });
    await expect(edition(w.id, { isDefault: true })).rejects.toThrow();
  });

  it('rejects an ISBN-13 that is not 13 digits', async () => {
    const w = await work();
    await expect(edition(w.id, { isbn13: '97807352112X2' })).rejects.toThrow();
  });

  it('allows only one primary category per work, but many secondary ones', async () => {
    const w = await work();
    const [a, b, c] = await Promise.all([category('a'), category('b'), category('c')]);
    await db.workCategory.create({ data: { workId: w.id, categoryId: a.id, isPrimary: true } });
    await db.workCategory.create({ data: { workId: w.id, categoryId: b.id } });
    await expect(
      db.workCategory.create({ data: { workId: w.id, categoryId: c.id, isPrimary: true } }),
    ).rejects.toThrow();
  });

  it('links a translation to its original work', async () => {
    const original = await work();
    const urdu = await work({ originalLanguage: 'ur', originalWorkId: original.id, relationType: 'TRANSLATION' });
    const found = await db.work.findUniqueOrThrow({ where: { id: original.id }, include: { derivedWorks: true } });
    expect(found.derivedWorks.map((d) => d.id)).toEqual([urdu.id]);
  });
});

describe('prepay rules', () => {
  it('keep a Pakistani mobile in E.164 and a count of parcels', async () => {
    const rule = (data: object) =>
      db.prepayRule.create({
        data: { phone: '+923001234567', prepayOnly: true, refusedWhenSet: 0, setAt: new Date(), ...data },
      });
    await expect(rule({ phone: '03001234567' })).rejects.toThrow();
    await expect(rule({ refusedWhenSet: -1 })).rejects.toThrow();
    await expect(rule({})).resolves.toMatchObject({ phone: '+923001234567', setByUserId: null });
  });
});

describe('order rules', () => {
  it('numbers orders from 10001', async () => {
    const order = await db.order.create({ data: orderData() });
    expect(order.number).toBeGreaterThanOrEqual(10_001);
  });

  it('requires total = subtotal + shipping + gift wrap − discount', async () => {
    await expect(db.order.create({ data: orderData({ totalPaisa: 225_000 }) })).rejects.toThrow();
    const wrapped = await db.order.create({
      data: orderData({ giftWrap: true, giftWrapPaisa: 15_000, totalPaisa: 235_000 }),
    });
    expect(wrapped.totalPaisa).toBe(235_000);
    await expect(
      db.order.create({ data: orderData({ giftWrap: true, giftWrapPaisa: 15_000, totalPaisa: 220_000 }) }),
    ).rejects.toThrow();
  });

  it('charges for gift wrap only on an order that asked for it, and never a negative fee', async () => {
    await expect(
      db.order.create({ data: orderData({ giftWrap: false, giftWrapPaisa: 15_000, totalPaisa: 235_000 }) }),
    ).rejects.toThrow();
    // Free gift wrap: asked for, nothing charged.
    expect((await db.order.create({ data: orderData({ giftWrap: true }) })).giftWrapPaisa).toBe(0);
    await expect(
      db.order.create({ data: orderData({ giftWrap: true, giftWrapPaisa: -100, totalPaisa: 219_900 }) }),
    ).rejects.toThrow();
    await expect(db.storeSettings.create({ data: { giftWrapPaisa: -1 } })).rejects.toThrow();
  });

  it('requires a positive quantity and line total = unit price × quantity', async () => {
    const w = await work();
    const e = await edition(w.id);
    const order = await db.order.create({ data: orderData() });
    const item = (extra: object) =>
      db.orderItem.create({
        data: {
          orderId: order.id,
          editionId: e.id,
          title: 'Edition',
          formatLabel: 'Paperback',
          unitPricePaisa: 100_000,
          quantity: 2,
          lineTotalPaisa: 200_000,
          ...extra,
        },
      });
    await expect(item({ quantity: 0, lineTotalPaisa: 0 })).rejects.toThrow();
    await expect(item({ lineTotalPaisa: 199_999 })).rejects.toThrow();
    await expect(item({})).resolves.toBeTruthy();
  });

  it('records a gateway payment reference only once per method', async () => {
    const order = await db.order.create({ data: orderData({ paymentMethod: 'JAZZCASH' }) });
    const pay = () =>
      db.payment.create({ data: { orderId: order.id, method: 'JAZZCASH', amountPaisa: 220_000, providerRef: 'T-1' } });
    await pay();
    await expect(pay()).rejects.toThrow();
  });
});

describe('customer rules', () => {
  const address = (userId: string, isDefault: boolean) =>
    db.address.create({
      data: {
        userId,
        recipientName: 'A',
        phone: '+923001234567',
        city: 'Lahore',
        area: 'Gulberg',
        line1: '1',
        isDefault,
      },
    });

  it('allows each customer one default address', async () => {
    const [a, b] = await Promise.all(
      ['a', 'b'].map((x) => db.user.create({ data: { name: x, email: `${x}@example.com` } })),
    );
    await address(a!.id, true);
    await address(a!.id, false);
    await address(b!.id, true);
    await expect(address(a!.id, true)).rejects.toThrow();
  });

  it('keeps a book on a wishlist once, and drops it with the customer or the book', async () => {
    const user = await db.user.create({ data: { name: 'C', email: 'c@example.com' } });
    const w = await work();
    await db.wishlistItem.create({ data: { userId: user.id, workId: w.id } });
    await expect(db.wishlistItem.create({ data: { userId: user.id, workId: w.id } })).rejects.toThrow();
    await db.work.delete({ where: { id: w.id } });
    expect(await db.wishlistItem.count()).toBe(0);
  });
});

describe('coupon rules', () => {
  it('needs a percentage between 1 and 100 for PERCENT coupons', async () => {
    await expect(db.coupon.create({ data: { code: 'BAD0', kind: 'PERCENT' } })).rejects.toThrow();
    await expect(db.coupon.create({ data: { code: 'BAD101', kind: 'PERCENT', percentOff: 101 } })).rejects.toThrow();
    await expect(db.coupon.create({ data: { code: 'OK10', kind: 'PERCENT', percentOff: 10 } })).resolves.toBeTruthy();
  });

  it('needs a positive amount for FIXED coupons and stores codes in upper case', async () => {
    await expect(db.coupon.create({ data: { code: 'NOAMOUNT', kind: 'FIXED' } })).rejects.toThrow();
    await expect(db.coupon.create({ data: { code: 'lower', kind: 'FREE_DELIVERY' } })).rejects.toThrow();
  });

  it('takes codes shoppers can type: 3 to 30 letters, digits and hyphens', async () => {
    for (const code of ['AB', 'EID 2026', '-EID', 'X'.repeat(31), 'EID_2026']) {
      await expect(db.coupon.create({ data: { code, kind: 'FREE_DELIVERY' } })).rejects.toThrow();
    }
    await expect(db.coupon.create({ data: { code: 'EID-2026', kind: 'FREE_DELIVERY' } })).resolves.toBeTruthy();
  });

  it('keeps a category while a code is limited to it', async () => {
    const category = await db.category.create({ data: { slug: 'exam', path: 'exam', depth: 0, name: 'Exam' } });
    await db.coupon.create({ data: { code: 'EXAM20', kind: 'PERCENT', percentOff: 20, categoryId: category.id } });
    await expect(db.category.delete({ where: { id: category.id } })).rejects.toThrow();
  });
});

describe('test helpers', () => {
  it('resetTables refuses to wipe a database that is not a test database', async () => {
    const other = new URL(inject('databaseUrl'));
    other.pathname = '/postgres';
    const notATestDb = createPrismaClient(other.toString());
    try {
      await expect(resetTables(notATestDb)).rejects.toThrow(/test database/);
    } finally {
      await notATestDb.$disconnect();
    }
  });
});

describe('migrations and schema.prisma agree', () => {
  it('leaves nothing for Prisma to change, so it never drops hand-written indexes on the next migration', () => {
    const run = () =>
      execFileSync(
        'pnpm',
        [
          'exec',
          'prisma',
          'migrate',
          'diff',
          '--from-config-datasource',
          '--to-schema',
          'prisma/schema.prisma',
          '--exit-code',
        ],
        {
          cwd: new URL('..', import.meta.url),
          env: { ...process.env, DIRECT_URL: inject('databaseUrl') },
          stdio: 'pipe',
        },
      );
    // --exit-code: 0 when there is no difference, 2 when there is one (execFileSync throws on non-zero).
    expect(run).not.toThrow();
  });

  it('installs pg_trgm in the extensions schema, not public', async () => {
    const rows = await db.$queryRaw<{ schema: string }[]>`
      SELECT n.nspname AS schema FROM pg_extension x JOIN pg_namespace n ON n.oid = x.extnamespace WHERE x.extname = 'pg_trgm'`;
    expect(rows).toEqual([{ schema: 'extensions' }]);
  });
});
