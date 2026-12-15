import { Prisma, type PrismaClient } from '@rp/db';
import { availabilityOf, effectivePrice, type ListQuery } from '@rp/shared/catalog';

const { sql, join, empty } = Prisma;

/**
 * Shopper-visible availability in SQL, for filters and filter counts. Must match availabilityOf() in
 * @rp/shared; test/catalog.test.ts checks every state against it.
 */
const AVAILABILITY = sql`(CASE
  WHEN e."stockQty" > 0 THEN 'in_stock'
  WHEN e."supply" = 'ON_ORDER' THEN 'on_order'
  WHEN e."supply" = 'PREORDER' THEN 'preorder'
  WHEN e."supply" = 'STOCKED' THEN 'out_of_stock'
  ELSE 'unavailable' END)`;
const PAY = sql`COALESCE(e."salePricePaisa", e."pricePaisa")`;
const FROM = sql`FROM "Edition" e JOIN "Work" w ON w.id = e."workId" LEFT JOIN "Publisher" p ON p.id = e."publisherId"`;

type Facet = 'language' | 'format' | 'availability' | 'publisher';

/**
 * WHERE conditions for live editions that match the query. `except` leaves one filter out, which is how each
 * facet counts its own values ("Urdu (12)" stays visible after picking English).
 */
function conditions(q: ListQuery, scopeIds: string[], except?: Facet): Prisma.Sql {
  const c: Prisma.Sql[] = [
    sql`e."isActive"`,
    sql`w."isActive"`,
    sql`EXISTS (SELECT 1 FROM "WorkCategory" wc WHERE wc."workId" = w.id AND wc."categoryId" = ANY(${scopeIds}::uuid[]))`,
  ];
  if (q.author) {
    c.push(sql`EXISTS (SELECT 1 FROM "WorkContributor" wcn JOIN "Contributor" ct ON ct.id = wcn."contributorId"
      WHERE wcn."workId" = w.id AND ct.slug = ${q.author})`);
  }
  if (q.language && except !== 'language') c.push(sql`e."languageCode" = ANY(${q.language}::text[])`);
  if (q.format && except !== 'format') c.push(sql`e."format"::text = ANY(${q.format}::text[])`);
  if (q.availability && except !== 'availability') c.push(sql`${AVAILABILITY} = ANY(${q.availability}::text[])`);
  if (q.publisher && except !== 'publisher') c.push(sql`p.slug = ANY(${q.publisher}::text[])`);
  if (q.priceMin != null) c.push(sql`${PAY} >= ${q.priceMin}`);
  if (q.priceMax != null) c.push(sql`${PAY} <= ${q.priceMax}`);
  return join(c, ' AND ');
}

const ORDER: Record<ListQuery['sort'], Prisma.Sql> = {
  newest: sql`w."createdAt" DESC`,
  bestselling: sql`COALESCE(s.sold, 0) DESC, w."createdAt" DESC`,
  price_asc: sql`m.pay ASC`,
  price_desc: sql`m.pay DESC`,
  title: sql`lower(w.title) ASC`,
};

/** Copies sold per work in the last 90 days. Only confirmed or completed orders count: an unconfirmed COD order
    costs nothing to place, so counting it would let anyone push a title up the bestsellers. */
const SOLD = sql`LEFT JOIN (
  SELECT ed."workId", SUM(oi.quantity) AS sold
  FROM "OrderItem" oi JOIN "Edition" ed ON ed.id = oi."editionId" JOIN "Order" o ON o.id = oi."orderId"
  WHERE o."placedAt" > now() - interval '90 days' AND o.status IN ('CONFIRMED', 'COMPLETED')
  GROUP BY ed."workId") s ON s."workId" = m."workId"`;

export async function listWorks(db: PrismaClient, q: ListQuery, scopeIds: string[]) {
  const where = conditions(q, scopeIds);
  const offset = (q.page - 1) * q.pageSize;

  // Each matching work once, shown with its default edition if that matches, otherwise its cheapest match.
  const pageRows = db.$queryRaw<{ workId: string; editionId: string }[]>`
    WITH m AS (
      SELECT DISTINCT ON (e."workId") e."workId", e.id AS "editionId", ${PAY} AS pay
      ${FROM} WHERE ${where}
      ORDER BY e."workId", e."isDefault" DESC, ${PAY} ASC, e.id
    )
    SELECT m."workId", m."editionId" FROM m JOIN "Work" w ON w.id = m."workId"
    ${q.sort === 'bestselling' ? SOLD : empty}
    ORDER BY ${ORDER[q.sort]}, w.id
    LIMIT ${q.pageSize} OFFSET ${offset}`;
  const total = db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT e."workId")::int AS n ${FROM} WHERE ${where}`;

  const facet = (name: Facet, value: Prisma.Sql, extra: Prisma.Sql = empty) =>
    db.$queryRaw<{ value: string; label?: string; count: number }[]>`
      SELECT ${value} AS value ${extra}, count(DISTINCT e."workId")::int AS count
      ${FROM} WHERE ${conditions(q, scopeIds, name)} AND ${value} IS NOT NULL
      ${name === 'availability' ? sql`AND ${AVAILABILITY} <> 'unavailable'` : empty}
      GROUP BY ${value} ${name === 'publisher' ? sql`, p.name` : empty}
      ORDER BY count DESC, value ASC`;

  const [rows, [count], language, format, availability, publisher] = await Promise.all([
    pageRows,
    total,
    facet('language', sql`e."languageCode"`),
    facet('format', sql`e."format"::text`),
    facet('availability', AVAILABILITY),
    facet('publisher', sql`p.slug`, sql`, p.name AS label`),
  ]);

  return {
    items: await hydrate(db, rows),
    total: count?.n ?? 0,
    page: q.page,
    pageSize: q.pageSize,
    pageCount: Math.ceil((count?.n ?? 0) / q.pageSize),
    facets: { language, format, availability, publisher },
  };
}

/** Loads authors and editions for a page of works in two queries (no query per work). */
async function hydrate(db: PrismaClient, rows: { workId: string; editionId: string }[]) {
  if (rows.length === 0) return [];
  const [works, editions] = await Promise.all([
    db.work.findMany({
      where: { id: { in: rows.map((r) => r.workId) } },
      select: {
        id: true,
        slug: true,
        title: true,
        titleUr: true,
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
  return rows.map(({ workId, editionId }) => {
    const w = workById.get(workId)!;
    const e = editionById.get(editionId)!;
    return {
      slug: w.slug,
      title: w.title,
      titleUr: w.titleUr,
      authors: w.contributors.map((c) => c.contributor),
      editionCount: w._count.editions,
      edition: {
        id: e.id,
        format: e.format,
        languageCode: e.languageCode,
        coverPath: e.coverPath,
        price: effectivePrice(e),
        availability: availabilityOf(e),
      },
    };
  });
}
