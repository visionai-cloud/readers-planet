import { Prisma, type PrismaClient } from '@rp/db';
import {
  availabilityOf,
  effectivePrice,
  goodreadsOf,
  RATING_FILTERS,
  type WorkCard,
  type WorkList,
} from '@rp/shared/catalog';
import type { ListQuery } from '@rp/shared/catalog-query';
import { searchTerm, type SearchTerm } from '@rp/shared';
import { COUNTED_SALE } from './sales';
import { editionMatch, searchHits, searchScore } from './search';
import { visibleWork } from './visibility';

const { sql, empty } = Prisma;

/**
 * Shopper-visible availability in SQL, for filters and filter counts. Must match availabilityOf() in
 * @rp/shared/catalog; test/catalog.test.ts checks every state against it.
 */
const AVAILABILITY = sql`(CASE
  WHEN e."stockQty" > 0 THEN 'in_stock'
  WHEN e."supply" = 'ON_ORDER' THEN 'on_order'
  WHEN e."supply" = 'PREORDER' THEN 'preorder'
  WHEN e."supply" = 'STOCKED' THEN 'out_of_stock'
  ELSE 'unavailable' END)`;
const PAY = sql`COALESCE(e."salePricePaisa", e."pricePaisa")`;
const FROM = sql`FROM "Edition" e JOIN "Work" w ON w.id = e."workId" LEFT JOIN "Publisher" p ON p.id = e."publisherId"`;

/** Live editions of visible works, narrowed by everything that isn't a facet (category, search, author, price, sale). */
function base(q: ListQuery, scopeIds: string[], search?: SearchTerm): Prisma.Sql {
  return sql`e."isActive" AND ${visibleWork('w', scopeIds, { editionJoined: true })}
    ${search ? sql`AND w.id IN ${searchHits(search)}` : empty}
    ${q.author ? sql`AND EXISTS (SELECT 1 FROM "WorkContributor" wcn JOIN "Contributor" ct ON ct.id = wcn."contributorId" WHERE wcn."workId" = w.id AND wcn.role = 'AUTHOR' AND ct.slug = ${q.author})` : empty}
    ${q.priceMin != null ? sql`AND ${PAY} >= ${q.priceMin}` : empty}
    ${q.priceMax != null ? sql`AND ${PAY} <= ${q.priceMax}` : empty}
    ${q.sale ? sql`AND e."salePricePaisa" < e."pricePaisa"` : empty}`;
}

/**
 * Rated at least `stars` on Goodreads, as the card shows it: staff typed both the average (in hundredths) and its count.
 */
const ratedAtLeast = (stars: number) => sql`(w."goodreadsCount" IS NOT NULL AND w."goodreadsRating" >= ${stars * 100})`;

/** Each facet filter as a boolean expression (TRUE when the shopper hasn't set it). */
function facetFlags(q: ListQuery) {
  return {
    rate: q.rating != null ? ratedAtLeast(q.rating) : sql`TRUE`,
    lang: q.language ? sql`e."languageCode" = ANY(${q.language}::text[])` : sql`TRUE`,
    fmt: q.format ? sql`e."format"::text = ANY(${q.format}::text[])` : sql`TRUE`,
    avail: q.availability ? sql`${AVAILABILITY} = ANY(${q.availability}::text[])` : sql`TRUE`,
    pub: q.publisher ? sql`p.slug = ANY(${q.publisher}::text[])` : sql`TRUE`,
    auth: q.authors
      ? sql`EXISTS (SELECT 1 FROM "WorkContributor" wcf JOIN "Contributor" cf ON cf.id = wcf."contributorId"
          WHERE wcf."workId" = w.id AND wcf.role = 'AUTHOR' AND cf.slug = ANY(${q.authors}::text[]))`
      : sql`TRUE`,
  };
}

const ORDER: Record<Exclude<ListQuery['sort'], 'relevance'>, Prisma.Sql> = {
  newest: sql`w."createdAt" DESC`,
  bestselling: sql`COALESCE(s.sold, 0) DESC, w."createdAt" DESC`,
  price_asc: sql`m.pay ASC`,
  price_desc: sql`m.pay DESC`,
  title: sql`lower(w.title) ASC`,
};

/** Copies sold in the last 90 days (counted sales only: sales.ts), for the works being listed only. */
const SOLD = sql`LEFT JOIN (
  SELECT ed."workId", SUM(oi.quantity) AS sold
  FROM "OrderItem" oi JOIN "Edition" ed ON ed.id = oi."editionId" JOIN "Order" o ON o.id = oi."orderId"
  WHERE ed."workId" IN (SELECT "workId" FROM m) AND o."placedAt" > now() - interval '90 days' AND ${COUNTED_SALE}
  GROUP BY ed."workId") s ON s."workId" = m."workId"`;

type FacetRow = { facet: string; value: string | null; label: string | null; count: number };

/**
 * The Author filter lists the authors with the most books on the list, and any the shopper picked: a catalog's
 * every author would fill the page (the filters are drawn three times: sidebar, phone sheet, no-script form). None on
 * an author's own page (`author`), where it would only list them.
 */
const AUTHOR_FACET_MAX = 30;

/**
 * One page of works plus the total and filter counts, in two queries (each holds one pool connection) and two
 * small lookups for the page's authors and editions. `withTotal: false` skips the second query (search suggestions
 * only need the first few books).
 */
export async function listWorks(
  db: PrismaClient,
  q: ListQuery,
  scopeIds: string[],
  { search = q.q ? searchTerm(q.q) : undefined, withTotal = true }: { search?: SearchTerm; withTotal?: boolean } = {},
): Promise<WorkList> {
  const f = facetFlags(q);
  const where = sql`${base(q, scopeIds, search)} AND ${f.lang} AND ${f.fmt} AND ${f.avail} AND ${f.pub} AND ${f.auth}
    AND ${f.rate}`;
  // IS TRUE, not "= isbn": an edition without an ISBN gives NULL, which would sort first under DESC.
  const isbnHit = search?.isbn ? sql`(e."isbn13" = ${search.isbn}) IS TRUE` : sql`FALSE`;
  // Relevance is per work, so it is computed after DISTINCT ON has picked one edition per work.
  const order =
    q.sort === 'relevance' && search
      ? sql`${searchScore(search, sql`m."isbnHit"`)} DESC, w."createdAt" DESC`
      : ORDER[q.sort === 'relevance' ? 'newest' : q.sort];

  // Each matching work once, shown with its best matching edition: when searching, the edition that itself matched
  // (ISBN, printed title, publisher); then one that can be bought, the default, the cheapest. A default edition out
  // of print never hides an in-stock one.
  const pageRows = db.$queryRaw<{ workId: string; editionId: string }[]>`
    WITH m AS (
      SELECT DISTINCT ON (e."workId") e."workId", e.id AS "editionId", ${PAY} AS pay, ${isbnHit} AS "isbnHit"
      ${FROM} WHERE ${where}
      ORDER BY e."workId", ${search ? sql`${editionMatch(search)} DESC,` : empty}
        (${AVAILABILITY} IN ('in_stock', 'on_order', 'preorder')) DESC, e."isDefault" DESC, ${PAY} ASC, e.id
    )
    SELECT m."workId", m."editionId" FROM m JOIN "Work" w ON w.id = m."workId"
    ${q.sort === 'bestselling' ? SOLD : empty}
    ORDER BY ${order}, w.id
    LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`;

  // Total and the facets in one pass, with the books on sale and the rating steps. Each facet counts works matching
  // every filter except its own, so "Urdu (12)" stays visible after picking English.
  const facetRows = !withTotal
    ? Promise.resolve([] as FacetRow[])
    : !q.facets
      ? db.$queryRaw<
          FacetRow[]
        >`SELECT 'total' AS facet, NULL AS value, NULL AS label, count(DISTINCT e."workId")::int AS count ${FROM} WHERE ${where}`
      : db.$queryRaw<FacetRow[]>`
    WITH x AS (
      SELECT e."workId", e."languageCode" AS lang, e."format"::text AS fmt, ${AVAILABILITY} AS avail,
        p.slug AS pub, p.name AS pub_name, (e."salePricePaisa" < e."pricePaisa") IS TRUE AS on_sale,
        ${f.lang} AS f_lang, ${f.fmt} AS f_fmt, ${f.avail} AS f_avail, ${f.pub} AS f_pub, ${f.auth} AS f_auth,
        ${f.rate} AS f_rate, ${Prisma.join(
          RATING_FILTERS.map((n) => sql`${ratedAtLeast(n)} AS ${Prisma.raw(`rated_${n}`)}`),
          ', ',
        )}
      ${FROM} WHERE ${base(q, scopeIds, search)}
    )
    SELECT 'total' AS facet, NULL AS value, NULL AS label, count(DISTINCT "workId")::int AS count
      FROM x WHERE f_lang AND f_fmt AND f_avail AND f_pub AND f_auth AND f_rate
    UNION ALL SELECT 'language', lang, NULL, count(DISTINCT "workId")::int
      FROM x WHERE f_fmt AND f_avail AND f_pub AND f_auth AND f_rate GROUP BY lang
    UNION ALL SELECT 'format', fmt, NULL, count(DISTINCT "workId")::int
      FROM x WHERE f_lang AND f_avail AND f_pub AND f_auth AND f_rate GROUP BY fmt
    UNION ALL SELECT 'availability', avail, NULL, count(DISTINCT "workId")::int
      FROM x WHERE f_lang AND f_fmt AND f_pub AND f_auth AND f_rate AND avail <> 'unavailable' GROUP BY avail
    UNION ALL SELECT 'publisher', pub, pub_name, count(DISTINCT "workId")::int
      FROM x WHERE f_lang AND f_fmt AND f_avail AND f_auth AND f_rate AND pub IS NOT NULL GROUP BY pub, pub_name
    UNION ALL SELECT 'author', slug, name, n FROM (
      SELECT ca.slug, ca.name, count(DISTINCT x."workId")::int AS n,
        row_number() OVER (ORDER BY count(DISTINCT x."workId") DESC, ca.name) AS rn
      FROM x JOIN "WorkContributor" wca ON wca."workId" = x."workId" AND wca.role = 'AUTHOR'
        JOIN "Contributor" ca ON ca.id = wca."contributorId"
      WHERE f_lang AND f_fmt AND f_avail AND f_pub AND f_rate ${q.author ? sql`AND FALSE` : empty}
      GROUP BY ca.slug, ca.name) a
    WHERE rn <= ${AUTHOR_FACET_MAX} OR slug = ANY(${q.authors ?? []}::text[])
    UNION ALL SELECT 'sale', NULL, NULL, count(DISTINCT "workId")::int
      FROM x WHERE f_lang AND f_fmt AND f_avail AND f_pub AND f_auth AND f_rate AND on_sale
    ${Prisma.join(
      RATING_FILTERS.map(
        (n) => sql`UNION ALL SELECT 'rating', ${String(n)}::text, NULL, count(DISTINCT "workId")::int
          FROM x WHERE f_lang AND f_fmt AND f_avail AND f_pub AND f_auth AND ${Prisma.raw(`rated_${n}`)}`,
      ),
      ' ',
    )}`;

  const [rows, counts] = await Promise.all([pageRows, facetRows]);
  const total = withTotal ? (counts.find((r) => r.facet === 'total')?.count ?? 0) : null;
  const facet = (name: string) =>
    counts
      .filter((r) => r.facet === name && r.value != null)
      .sort((a, b) => b.count - a.count || a.value!.localeCompare(b.value!))
      .map((r) =>
        name === 'publisher' || name === 'author'
          ? { value: r.value!, label: r.label!, count: r.count }
          : { value: r.value!, count: r.count },
      );

  return {
    items: await hydrate(db, rows),
    total,
    page: q.page,
    pageSize: q.pageSize,
    pageCount: total == null ? null : Math.ceil(total / q.pageSize),
    facets:
      q.facets && withTotal
        ? {
            language: facet('language'),
            format: facet('format'),
            availability: facet('availability'),
            publisher: facet('publisher'),
            author: facet('author'),
            onSale: counts.find((r) => r.facet === 'sale')?.count ?? 0,
            // In the filter's own order (4 stars and up first), and only the steps some book reaches.
            rating: RATING_FILTERS.flatMap((n) => {
              const c = counts.find((r) => r.facet === 'rating' && r.value === String(n))?.count ?? 0;
              return c > 0 ? [{ value: String(n), count: c }] : [];
            }),
          }
        : null,
  };
}

/** Loads authors and editions for a page of works in two queries (no query per work). */
async function hydrate(db: PrismaClient, rows: { workId: string; editionId: string }[]): Promise<WorkCard[]> {
  if (rows.length === 0) return [];
  const [works, editions] = await Promise.all([
    db.work.findMany({
      where: { id: { in: rows.map((r) => r.workId) } },
      select: {
        id: true,
        slug: true,
        title: true,
        titleUr: true,
        goodreadsRating: true,
        goodreadsCount: true,
        contributors: {
          where: { role: 'AUTHOR' },
          orderBy: { position: 'asc' },
          select: { contributor: { select: { slug: true, name: true } } },
        },
        _count: { select: { editions: { where: { isActive: true } } } },
      },
    }),
    db.edition.findMany({ where: { id: { in: rows.map((r) => r.editionId) } } }),
  ]);
  const workById = new Map(works.map((w) => [w.id, w]));
  const editionById = new Map(editions.map((e) => [e.id, e]));
  // A work or edition deleted between the two queries is skipped rather than failing the whole page.
  return rows.flatMap(({ workId, editionId }) => {
    const w = workById.get(workId);
    const e = editionById.get(editionId);
    if (!w || !e) return [];
    return [
      {
        slug: w.slug,
        title: w.title,
        titleUr: w.titleUr,
        authors: w.contributors.map((c) => c.contributor),
        editionCount: w._count.editions,
        rating: goodreadsOf(w),
        edition: {
          id: e.id,
          format: e.format,
          languageCode: e.languageCode,
          coverPath: e.coverPath,
          price: effectivePrice(e),
          availability: availabilityOf(e),
        },
      },
    ];
  });
}

/**
 * Cards for these works, in the order given (a customer's wishlist): each work still visible to shoppers, with the
 * edition a listing would show for it. Works no longer visible are left out.
 */
export async function workCards(db: PrismaClient, workIds: string[], categoryIds: string[]): Promise<WorkCard[]> {
  if (workIds.length === 0) return [];
  const rows = await db.$queryRaw<{ workId: string; editionId: string }[]>`
    SELECT DISTINCT ON (e."workId") e."workId", e.id AS "editionId"
    ${FROM}
    WHERE e."workId" = ANY(${workIds}::uuid[]) AND e."isActive"
      AND ${visibleWork('w', categoryIds, { editionJoined: true })}
    ORDER BY e."workId", (${AVAILABILITY} IN ('in_stock', 'on_order', 'preorder')) DESC, e."isDefault" DESC, ${PAY} ASC, e.id`;
  const byWork = new Map(rows.map((r) => [r.workId, r]));
  return hydrate(
    db,
    workIds.flatMap((id) => byWork.get(id) ?? []),
  );
}
