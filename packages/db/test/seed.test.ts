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

  it('builds shelves three levels deep, each under its parent', async () => {
    await seed(db);
    const leaf = await db.category.findUniqueOrThrow({
      where: { path: 'non-fiction/self-help/habits-and-productivity' },
      include: { parent: { include: { parent: true } }, works: { include: { work: true } } },
    });
    expect(leaf.depth).toBe(2);
    expect(leaf.parent?.path).toBe('non-fiction/self-help');
    expect(leaf.parent?.parent?.path).toBe('non-fiction');
    expect(leaf.works.map((w) => w.work.slug)).toContain('atomic-habits');
  });

  it('runs again on a database seeded before a book moved shelf, leaving it one primary category', async () => {
    await seed(db);
    // As seeded before the third level: Atomic Habits' primary category was Non-fiction › Self-help.
    const work = await db.work.findUniqueOrThrow({ where: { slug: 'atomic-habits' } });
    const old = await db.category.findUniqueOrThrow({ where: { path: 'non-fiction/self-help' } });
    await db.workCategory.deleteMany({ where: { workId: work.id } });
    await db.workCategory.create({ data: { workId: work.id, categoryId: old.id, isPrimary: true } });

    await seed(db);
    const links = await db.workCategory.findMany({ where: { workId: work.id }, include: { category: true } });
    expect(links.map((l) => [l.category.path, l.isPrimary])).toEqual([
      ['non-fiction/self-help/habits-and-productivity', true],
    ]);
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
