import type { PrismaClient } from '@rp/db';
import type { CategoryNode } from '@rp/shared/catalog';
import { visibleWork } from './visibility';

export interface VisibleCategory {
  id: string;
  parentId: string | null;
  path: string;
  name: string;
  nameUr: string | null;
  sortOrder: number;
}

/** True when `path` is `root` or inside it. Compares whole segments, so `fiction-x` is not inside `fiction`. */
export const isWithin = (path: string, root: string) => path === root || path.startsWith(root + '/');

/** Active categories whose ancestors are all active too, ordered for display. A few hundred rows at most. */
export async function visibleCategories(db: PrismaClient): Promise<VisibleCategory[]> {
  const all = await db.category.findMany({
    select: { id: true, parentId: true, path: true, name: true, nameUr: true, sortOrder: true, isActive: true },
    orderBy: [{ depth: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
  });
  const inactive = all.filter((c) => !c.isActive).map((c) => c.path);
  return all.filter((c) => c.isActive && !inactive.some((p) => isWithin(c.path, p))).map(({ isActive: _, ...c }) => c);
}

/**
 * Works per category, counting each work once per category even when it is listed in several subcategories.
 * Only works passing the shared visibility rule count (visibility.ts), so counts match listings.
 */
export async function workCounts(db: PrismaClient, visible: VisibleCategory[]): Promise<Map<string, number>> {
  if (visible.length === 0) return new Map();
  const ids = visible.map((c) => c.id);
  const rows = await db.$queryRaw<{ id: string; n: number }[]>`
    SELECT a.id, count(DISTINCT wc."workId")::int AS n
    FROM "Category" a
    JOIN "Category" d ON d.id = ANY(${ids}::uuid[])
      AND (d.path = a.path OR left(d.path, length(a.path) + 1) = a.path || '/')
    JOIN "WorkCategory" wc ON wc."categoryId" = d.id
    JOIN "Work" w ON w.id = wc."workId"
    WHERE a.id = ANY(${ids}::uuid[]) AND ${visibleWork('w', null)} -- the join to d already ensures a visible category
    GROUP BY a.id`;
  return new Map(rows.map((r) => [r.id, r.n]));
}

export type { CategoryNode };

export function buildTree(visible: VisibleCategory[], counts: Map<string, number>): CategoryNode[] {
  const nodes = new Map(
    visible.map((c) => [
      c.id,
      {
        path: c.path,
        name: c.name,
        nameUr: c.nameUr,
        workCount: counts.get(c.id) ?? 0,
        children: [] as CategoryNode[],
      },
    ]),
  );
  const roots: CategoryNode[] = [];
  for (const c of visible) {
    const node = nodes.get(c.id)!;
    const parent = c.parentId ? nodes.get(c.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  return roots;
}

/** Category ids to search for a listing: the category and everything under it. */
export const subtreeIds = (visible: VisibleCategory[], path: string) =>
  visible.filter((c) => isWithin(c.path, path)).map((c) => c.id);

/** The category and its ancestors, root first: the breadcrumb trail for a category or a book's primary category. */
export const breadcrumbOf = (visible: VisibleCategory[], path: string) =>
  visible.filter((c) => isWithin(path, c.path)).map((c) => ({ path: c.path, name: c.name }));

export interface CategorySnapshot {
  visible: VisibleCategory[];
  counts: Map<string, number>;
  /** Old paths of categories staff moved or renamed, to their current paths. */
  moved: Map<string, string>;
}

/**
 * Visible categories, their book counts and old addresses, read at most once per `ttlMs` (default 60 s, matching the catalog's
 * public max-age) instead of on every request. Requests that arrive together share one read. Call invalidate()
 * after staff edit categories or the catalog, so the next request reads fresh data.
 */
export function categoryCache(db: PrismaClient, ttlMs = 60_000, now: () => number = Date.now) {
  let entry: { at: number; value: Promise<CategorySnapshot> } | null = null;
  return {
    get(): Promise<CategorySnapshot> {
      if (entry && now() - entry.at < ttlMs) return entry.value;
      const value = (async () => {
        const [visible, oldPaths] = await Promise.all([
          visibleCategories(db),
          db.categoryPath.findMany({ select: { path: true, category: { select: { path: true } } } }),
        ]);
        const moved = new Map(oldPaths.map((p) => [p.path, p.category.path]));
        return { visible, counts: await workCounts(db, visible), moved };
      })();
      entry = { at: now(), value };
      // A failed read must not stay cached.
      value.catch(() => {
        if (entry?.value === value) entry = null;
      });
      return value;
    },
    invalidate() {
      entry = null;
    },
  };
}

export type CategoryCache = ReturnType<typeof categoryCache>;
