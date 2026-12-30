import type { PrismaClient } from '@rp/db';
import type { SearchTerm } from '@rp/shared';
import type { ContributorProfile, SearchSuggestions } from '@rp/shared/catalog';
import { workCards } from './listing';
import { contributorMatch, contributorScore } from './search';
import { visibleWork } from './visibility';

/**
 * An author's page: profile, number of visible books, and any series their books belong to, in reading order.
 * Queries: the person, their visible books, the series, then the series books' cards and languages and the count of
 * editions.
 * Their books come from GET /api/v1/works?author=<slug>. Only the AUTHOR role counts: null when they have no
 * visible book as author (translators, editors, foreword writers… don't get an author page).
 */
export async function getContributor(
  db: PrismaClient,
  slug: string,
  visibleCategoryIds: string[],
): Promise<ContributorProfile | null> {
  const person = await db.contributor.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, nameUr: true, bio: true, tagline: true, photoPath: true },
  });
  if (!person) return null;

  const own = await db.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT w.id FROM "Work" w JOIN "WorkContributor" wc ON wc."workId" = w.id
    WHERE wc."contributorId" = ${person.id}::uuid AND wc.role = 'AUTHOR' AND ${visibleWork('w', visibleCategoryIds)}`;
  if (own.length === 0) return null;

  // Every visible book in the series this author's books belong to, whoever wrote it, so the reading order is complete.
  const entries = await db.$queryRaw<
    {
      seriesSlug: string;
      seriesName: string;
      position: number;
      id: string;
      slug: string;
      title: string;
      titleUr: string | null;
    }[]
  >`
    SELECT s.slug AS "seriesSlug", s.name AS "seriesName", sw.position, w.id, w.slug, w.title, w."titleUr"
    FROM "SeriesWork" sw JOIN "Series" s ON s.id = sw."seriesId" JOIN "Work" w ON w.id = sw."workId"
    WHERE sw."seriesId" IN (SELECT "seriesId" FROM "SeriesWork" WHERE "workId" = ANY(${own.map((r) => r.id)}::uuid[]))
      AND ${visibleWork('w', visibleCategoryIds)}
    ORDER BY s.name, s.slug, sw.position`;
  // Each series book's price and language as its card shows them, and the languages of its editions on sale.
  const seriesIds = [...new Set(entries.map((e) => e.id))];
  const ownIds = own.map((r) => r.id);
  const [cards, languageRows, editionCount, ownLanguages] = await Promise.all([
    workCards(db, seriesIds, visibleCategoryIds),
    seriesIds.length === 0
      ? []
      : db.$queryRaw<{ workId: string; languages: string[] }[]>`
          SELECT "workId", array_agg(DISTINCT "languageCode" ORDER BY "languageCode") AS languages
          FROM "Edition" WHERE "workId" = ANY(${seriesIds}::uuid[]) AND "isActive" GROUP BY "workId"`,
    db.edition.count({ where: { workId: { in: ownIds }, isActive: true } }),
    // The languages their books are on sale in, the one most of their books are in first.
    db.$queryRaw<{ languageCode: string }[]>`
      SELECT "languageCode" FROM "Edition" WHERE "workId" = ANY(${ownIds}::uuid[]) AND "isActive"
      GROUP BY "languageCode" ORDER BY count(DISTINCT "workId") DESC, "languageCode"`,
  ]);
  const cardOf = new Map(cards.map((c) => [c.slug, c]));
  const languagesOf = new Map(languageRows.map((r) => [r.workId, r.languages]));

  const series = new Map<string, ContributorProfile['series'][number]>();
  for (const e of entries) {
    const card = cardOf.get(e.slug);
    if (!card) continue;
    const shown = card.edition.languageCode;
    const entry = series.get(e.seriesSlug) ?? { slug: e.seriesSlug, name: e.seriesName, works: [] };
    entry.works.push({
      position: e.position,
      slug: e.slug,
      title: e.title,
      titleUr: e.titleUr,
      languageCode: shown,
      price: card.edition.price,
      languages: [shown, ...(languagesOf.get(e.id) ?? []).filter((l) => l !== shown)],
      edition: {
        id: card.edition.id,
        format: card.edition.format,
        coverPath: card.edition.coverPath,
        availability: card.edition.availability,
      },
    });
    series.set(e.seriesSlug, entry);
  }

  const { id: _, ...profile } = person;
  return {
    ...profile,
    workCount: own.length,
    languages: ownLanguages.map((r) => r.languageCode),
    editionCount,
    series: [...series.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Up to `limit` authors (AUTHOR role) whose name or spellings match, with their number of visible books. */
export async function suggestContributors(db: PrismaClient, s: SearchTerm, visibleCategoryIds: string[], limit = 3) {
  // Scored once per person (not per book); their visible books as author are counted in a separate lateral query.
  return db.$queryRaw<SearchSuggestions['authors']>`
    SELECT c.slug, c.name, c."nameUr", n."workCount"
    FROM "Contributor" c
    JOIN LATERAL (
      SELECT count(DISTINCT w.id)::int AS "workCount"
      FROM "WorkContributor" wc JOIN "Work" w ON w.id = wc."workId"
      WHERE wc."contributorId" = c.id AND wc.role = 'AUTHOR' AND ${visibleWork('w', visibleCategoryIds)}
    ) n ON n."workCount" > 0
    WHERE ${contributorMatch(s)}
    -- Exact or starts-with on any of their names first, then the closest name or spelling.
    ORDER BY CASE
      WHEN lower(c.name) LIKE ${s.startsWith} OR app.urdu_fold(c."nameUr") LIKE ${s.startsWith}
        OR EXISTS (SELECT 1 FROM unnest(c.aliases) AS alias WHERE app.urdu_fold(alias) LIKE ${s.startsWith}) THEN 2
      ELSE ${contributorScore(s)} END DESC,
      n."workCount" DESC, c.name
    LIMIT ${limit}`;
}

/** Whether the person at `slug` has a page on the store: a visible book with them as author (getContributor's rule). */
export async function hasAuthorPage(db: PrismaClient, slug: string, visibleCategoryIds: string[]): Promise<boolean> {
  const [row] = await db.$queryRaw<{ ok: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "Contributor" c
      JOIN "WorkContributor" wc ON wc."contributorId" = c.id AND wc.role = 'AUTHOR'
      JOIN "Work" w ON w.id = wc."workId"
      WHERE c.slug = ${slug} AND ${visibleWork('w', visibleCategoryIds)}) AS ok`;
  return row?.ok ?? false;
}

/** Every author with a visible book (the AUTHOR role), by name, with their number of visible books: Authors A–Z. */
export async function listAuthors(db: PrismaClient, visibleCategoryIds: string[]) {
  return db.$queryRaw<
    { slug: string; name: string; nameUr: string | null; photoPath: string | null; workCount: number }[]
  >`
    SELECT c.slug, c.name, c."nameUr", c."photoPath", count(DISTINCT w.id)::int AS "workCount"
    FROM "Contributor" c
    JOIN "WorkContributor" wc ON wc."contributorId" = c.id AND wc.role = 'AUTHOR'
    JOIN "Work" w ON w.id = wc."workId"
    WHERE ${visibleWork('w', visibleCategoryIds)}
    GROUP BY c.id
    ORDER BY lower(c.name), c.slug
    LIMIT 5000`;
}
