import type { PrismaClient } from '@rp/db';
import type { SearchTerm } from '@rp/shared';
import { contributorMatch } from './search';
import { visibleWork } from './visibility';

/**
 * An author's page: profile, number of visible books, and any series their books belong to, in reading order.
 * Their books come from GET /api/v1/works?author=<slug>. Null when they have no visible book (people credited only
 * on an edition, such as a translator, don't get a page yet).
 */
export async function getContributor(db: PrismaClient, slug: string, visibleCategoryIds: string[]) {
  const person = await db.contributor.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, nameUr: true, bio: true, photoPath: true },
  });
  if (!person) return null;

  const own = await db.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT w.id FROM "Work" w JOIN "WorkContributor" wc ON wc."workId" = w.id
    WHERE wc."contributorId" = ${person.id}::uuid AND ${visibleWork('w', visibleCategoryIds)}`;
  if (own.length === 0) return null;

  const memberships = await db.seriesWork.findMany({
    where: { workId: { in: own.map((r) => r.id) } },
    select: { seriesId: true },
  });
  const seriesIds = [...new Set(memberships.map((m) => m.seriesId))];
  const entries = await db.seriesWork.findMany({
    where: { seriesId: { in: seriesIds } },
    orderBy: [{ seriesId: 'asc' }, { position: 'asc' }],
    include: { series: true, work: { select: { id: true, slug: true, title: true, titleUr: true } } },
  });
  // Every visible book in those series, whoever wrote it, so the reading order is complete.
  const visibleInSeries = new Set(
    entries.length === 0
      ? []
      : (
          await db.$queryRaw<{ id: string }[]>`
            SELECT w.id FROM "Work" w WHERE w.id = ANY(${entries.map((e) => e.workId)}::uuid[]) AND ${visibleWork('w', visibleCategoryIds)}`
        ).map((r) => r.id),
  );
  const series = new Map<
    string,
    { slug: string; name: string; works: { position: number; slug: string; title: string; titleUr: string | null }[] }
  >();
  for (const e of entries) {
    if (!visibleInSeries.has(e.workId)) continue;
    const s = series.get(e.seriesId) ?? { slug: e.series.slug, name: e.series.name, works: [] };
    s.works.push({ position: e.position, slug: e.work.slug, title: e.work.title, titleUr: e.work.titleUr });
    series.set(e.seriesId, s);
  }

  const { id: _, ...profile } = person;
  return {
    ...profile,
    workCount: own.length,
    series: [...series.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Up to `limit` authors whose name or spellings match, with their number of visible books; closest first. */
export async function suggestContributors(db: PrismaClient, s: SearchTerm, visibleCategoryIds: string[], limit = 3) {
  return db.$queryRaw<{ slug: string; name: string; nameUr: string | null; workCount: number }[]>`
    SELECT c.slug, c.name, c."nameUr", count(DISTINCT w.id)::int AS "workCount"
    FROM "Contributor" c
    JOIN "WorkContributor" wc ON wc."contributorId" = c.id
    JOIN "Work" w ON w.id = wc."workId"
    WHERE ${contributorMatch(s)} AND ${visibleWork('w', visibleCategoryIds)}
    GROUP BY c.id
    ORDER BY max(CASE WHEN lower(c.name) LIKE ${s.startsWith} THEN 2 ELSE extensions.word_similarity(${s.text}::text, c.name) END) DESC,
      "workCount" DESC, c.name
    LIMIT ${limit}`;
}
