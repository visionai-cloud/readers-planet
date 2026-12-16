import type { PrismaClient } from '@rp/db';
import { SITEMAP_PAGE_SIZE, type SitemapIndexResponse, type SitemapWorksResponse } from '@rp/shared/catalog';
import type { VisibleCategory } from './categories';
import { visibleWork } from './visibility';

// Every catalog page shoppers can open, by the same visibility rule as the pages themselves (visibility.ts), so the
// sitemap never lists a 404. Books come in pages, one sitemap file each.

export async function sitemapIndex(
  db: PrismaClient,
  visible: VisibleCategory[],
  counts: Map<string, number>,
  pageSize = SITEMAP_PAGE_SIZE,
): Promise<SitemapIndexResponse> {
  const ids = visible.map((c) => c.id);
  const [[total], authors] = await Promise.all([
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Work" w WHERE ${visibleWork('w', ids)}`,
    db.$queryRaw<{ slug: string }[]>`
      SELECT DISTINCT c.slug FROM "Contributor" c
      JOIN "WorkContributor" wc ON wc."contributorId" = c.id AND wc.role = 'AUTHOR'
      JOIN "Work" w ON w.id = wc."workId"
      WHERE ${visibleWork('w', ids)} ORDER BY c.slug`,
  ]);
  return {
    categories: visible.filter((c) => (counts.get(c.id) ?? 0) > 0).map((c) => ({ path: c.path })),
    authors,
    workPages: Math.ceil((total?.n ?? 0) / pageSize),
  };
}

/** One page of visible books by slug, each dated by its latest change: the book's own or an active edition's. */
export async function sitemapWorks(
  db: PrismaClient,
  visible: VisibleCategory[],
  page: number,
  pageSize = SITEMAP_PAGE_SIZE,
): Promise<SitemapWorksResponse> {
  const rows = await db.$queryRaw<{ slug: string; updatedAt: Date }[]>`
    SELECT w.slug, GREATEST(w."updatedAt", (SELECT max(e."updatedAt") FROM "Edition" e
      WHERE e."workId" = w.id AND e."isActive")) AS "updatedAt"
    FROM "Work" w WHERE ${visibleWork(
      'w',
      visible.map((c) => c.id),
    )}
    ORDER BY w.slug LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
  return { items: rows.map((w) => ({ slug: w.slug, updatedAt: w.updatedAt.toISOString() })) };
}
