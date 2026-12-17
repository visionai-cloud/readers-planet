import { describe, expect, it } from 'vitest';
import {
  breadcrumbOf,
  buildTree,
  categoryCache,
  isWithin,
  subtreeIds,
  type VisibleCategory,
} from '../src/catalog/categories';

const c = (id: string, path: string, parentId: string | null): VisibleCategory => ({
  id,
  path,
  parentId,
  name: path,
  nameUr: null,
  sortOrder: 0,
});

describe('isWithin', () => {
  it('matches the category itself and anything under it, by whole path segments', () => {
    expect(isWithin('fiction', 'fiction')).toBe(true);
    expect(isWithin('fiction/classics', 'fiction')).toBe(true);
    expect(isWithin('fiction-and-poetry', 'fiction')).toBe(false);
    expect(isWithin('fiction', 'fiction/classics')).toBe(false);
  });
});

describe('buildTree and subtreeIds', () => {
  const visible = [
    c('1', 'fiction', null),
    c('2', 'fiction/classics', '1'),
    c('3', 'fiction/classics/russian', '2'),
    c('4', 'urdu', null),
  ];

  it('nests categories under their parents, keeping input order, with counts (0 when missing)', () => {
    const tree = buildTree(
      visible,
      new Map([
        ['1', 5],
        ['2', 3],
      ]),
    );
    expect(tree.map((n) => [n.path, n.workCount])).toEqual([
      ['fiction', 5],
      ['urdu', 0],
    ]);
    expect(tree[0]!.children[0]!.children[0]!.path).toBe('fiction/classics/russian');
  });

  it('collects a category and all its descendants', () => {
    expect(subtreeIds(visible, 'fiction/classics')).toEqual(['2', '3']);
    expect(subtreeIds(visible, 'urdu')).toEqual(['4']);
  });
});

describe('breadcrumbOf', () => {
  it('lists the category and its ancestors, root first', () => {
    const visible = [c('1', 'fiction', null), c('2', 'fiction/classics', '1'), c('3', 'urdu', null)];
    expect(breadcrumbOf(visible, 'fiction/classics')).toEqual([
      { path: 'fiction', name: 'fiction' },
      { path: 'fiction/classics', name: 'fiction/classics' },
    ]);
  });
});

describe('categoryCache', () => {
  // A fake client: counts how often the category table and the count query are read.
  const fakeDb = () => {
    const calls = { categories: 0, counts: 0 };
    const db = {
      category: {
        findMany: async () => (
          calls.categories++,
          [{ id: '1', parentId: null, path: 'a', name: 'A', nameUr: null, sortOrder: 0, isActive: true }]
        ),
      },
      categoryPath: { findMany: async () => [{ path: 'old-a', category: { path: 'a' } }] },
      $queryRaw: async () => (calls.counts++, [{ id: '1', n: 4 }]),
    };
    return { db: db as unknown as Parameters<typeof categoryCache>[0], calls };
  };

  it('reads categories and counts once per time-to-live, and again after invalidate()', async () => {
    let now = 0;
    const { db, calls } = fakeDb();
    const cache = categoryCache(db, 60_000, () => now);
    const first = await cache.get();
    await cache.get();
    expect(calls).toEqual({ categories: 1, counts: 1 });
    expect(first.counts.get('1')).toBe(4);
    // Old addresses of moved categories, so an unknown path is answered from memory.
    expect(first.moved.get('old-a')).toBe('a');
    now = 60_001;
    await cache.get();
    expect(calls).toEqual({ categories: 2, counts: 2 });
    cache.invalidate();
    await cache.get();
    expect(calls).toEqual({ categories: 3, counts: 3 });
  });

  it('shares one read between requests that arrive together', async () => {
    const { db, calls } = fakeDb();
    const cache = categoryCache(db, 60_000, () => 0);
    await Promise.all([cache.get(), cache.get(), cache.get()]);
    expect(calls.categories).toBe(1);
  });

  it('does not keep a failed read: the next request tries again', async () => {
    let fail = true;
    const db = {
      category: {
        findMany: async () => {
          if (fail) throw new Error('db down');
          return [];
        },
      },
      categoryPath: { findMany: async () => [] },
      $queryRaw: async () => [],
    } as unknown as Parameters<typeof categoryCache>[0];
    const cache = categoryCache(db, 60_000, () => 0);
    await expect(cache.get()).rejects.toThrow('db down');
    fail = false;
    await expect(cache.get()).resolves.toEqual({ visible: [], counts: new Map(), moved: new Map() });
  });
});
