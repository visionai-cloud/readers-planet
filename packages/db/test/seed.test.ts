import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { createPrismaClient } from '../src/index';
import { seed } from '../src/seed';
import { resetTables } from './test-db';

const db = createPrismaClient(inject('databaseUrl'));
afterAll(() => db.$disconnect());
beforeEach(() => resetTables(db));

describe('seed', () => {
  it('loads a sample catalog that satisfies every database rule, and can run twice', async () => {
    await seed(db);
    const first = await Promise.all([
      db.work.count(),
      db.edition.count(),
      db.category.count(),
      db.shippingZone.count(),
    ]);
    await seed(db);
    const second = await Promise.all([
      db.work.count(),
      db.edition.count(),
      db.category.count(),
      db.shippingZone.count(),
    ]);
    expect(second).toEqual(first);
    expect(first[0]).toBeGreaterThan(0);
  });

  it('links the Urdu translation to the original and gives every work a default edition and primary category', async () => {
    await seed(db);
    const original = await db.work.findUniqueOrThrow({
      where: { slug: 'atomic-habits' },
      include: { derivedWorks: true },
    });
    expect(original.derivedWorks.map((w) => w.slug)).toContain('atomic-habits-urdu');

    const works = await db.work.findMany({ include: { editions: true, categories: true } });
    for (const w of works) {
      expect(
        w.editions.filter((e) => e.isDefault),
        w.slug,
      ).toHaveLength(1);
      expect(
        w.categories.filter((c) => c.isPrimary),
        w.slug,
      ).toHaveLength(1);
    }
  });
});
