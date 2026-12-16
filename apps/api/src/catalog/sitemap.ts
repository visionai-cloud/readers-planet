import type { PrismaClient } from '@rp/db';
import type { SitemapResponse } from '@rp/shared/catalog';
import type { VisibleCategory } from './categories';
import { visibleWork } from './visibility';

/**
 * Every catalog page shoppers can open, by the same visibility rule as the pages themselves (visibility.ts), so the
 * sitemap never lists a 404. One query per kind; fine for tens of thousands of books (a sitemap file holds 50,000).
 */
export async function sitemapEntries(
  db: PrismaClient,
  visible: VisibleCategory[],
  counts: Map<string, number>,
): Promise<SitemapResponse> {
  const ids = visible.map((c) => c.id);
  const [works, authors] = await Promise.all([
    db.$queryRaw<{ slug: string; updatedAt: Date }[]>`
      SELECT w.slug, w."updatedAt" FROM "Work" w WHERE ${visibleWork('w', ids)} ORDER BY w.slug`,
    db.$queryRaw<{ slug: string }[]>`
      SELECT DISTINCT c.slug FROM "Contributor" c
      JOIN "WorkContributor" wc ON wc."contributorId" = c.id AND wc.role = 'AUTHOR'
      JOIN "Work" w ON w.id = wc."workId"
      WHERE ${visibleWork('w', ids)} ORDER BY c.slug`,
  ]);
  return {
    works: works.map((w) => ({ slug: w.slug, updatedAt: w.updatedAt.toISOString() })),
    categories: visible.filter((c) => (counts.get(c.id) ?? 0) > 0).map((c) => ({ path: c.path })),
    authors,
  };
}
