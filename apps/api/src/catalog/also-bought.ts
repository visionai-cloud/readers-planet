import { Prisma, type PrismaClient } from '@rp/db';
import { MIN_PAIRING_CUSTOMERS, type AlsoBought, type AlsoLike } from '@rp/shared/catalog';
import { workCards } from './listing';
import { COUNTED_SALE } from './sales';
import { visibleWork } from './visibility';

// What else a book's or an author's customers bought (design: m-product.html "Readers also bought" and the Added sheet's
// "Often bought together"; m-author.html "Readers also like"). Customers are phone numbers, as staff see them. Counted
// sales only (sales.ts), and a pairing only once MIN_PAIRING_CUSTOMERS different customers made it.

const { sql } = Prisma;

/** Candidates asked of the database: more than shown, as hidden books drop out afterwards. */
const SHELF_CANDIDATES = 12;
const SHELF_SIZE = 6;
const TOGETHER_SIZE = 3;
const AUTHORS_SHOWN = 8;

type Pairing = { workId: string };

/**
 * Books bought with a visible book (by its slug): by the same customers in any of their orders, and in the same orders.
 * A book's family (its original and translations) stays out: its page lists them as editions. Null for no such book.
 */
export async function alsoBought(db: PrismaClient, slug: string, visibleIds: string[]): Promise<AlsoBought | null> {
  const [book] = await db.$queryRaw<{ id: string; family: string }[]>`
    SELECT w.id, COALESCE(w."originalWorkId", w.id) AS family FROM "Work" w
    WHERE w.slug = ${slug} AND ${visibleWork('w', visibleIds)}`;
  if (!book) return null;
  const notFamily = sql`COALESCE(ow."originalWorkId", ow.id) <> ${book.family}::uuid`;
  const [byCustomer, inOrder] = await Promise.all([
    db.$queryRaw<Pairing[]>`
      WITH buyers AS (
        SELECT DISTINCT o.phone FROM "Edition" e
        JOIN "OrderItem" i ON i."editionId" = e.id JOIN "Order" o ON o.id = i."orderId"
        WHERE e."workId" = ${book.id}::uuid AND ${COUNTED_SALE})
      SELECT ow.id AS "workId" FROM buyers b
      JOIN "Order" o ON o.phone = b.phone JOIN "OrderItem" i ON i."orderId" = o.id
      JOIN "Edition" e ON e.id = i."editionId" JOIN "Work" ow ON ow.id = e."workId"
      WHERE ${COUNTED_SALE} AND ${notFamily}
      GROUP BY ow.id HAVING count(DISTINCT o.phone) >= ${MIN_PAIRING_CUSTOMERS}
      ORDER BY count(DISTINCT o.phone) DESC, max(o."placedAt") DESC, lower(ow.title), ow.id
      LIMIT ${SHELF_CANDIDATES}`,
    db.$queryRaw<Pairing[]>`
      SELECT ow.id AS "workId" FROM "Edition" e1
      JOIN "OrderItem" i1 ON i1."editionId" = e1.id JOIN "Order" o ON o.id = i1."orderId"
      JOIN "OrderItem" i ON i."orderId" = o.id JOIN "Edition" e ON e.id = i."editionId"
      JOIN "Work" ow ON ow.id = e."workId"
      WHERE e1."workId" = ${book.id}::uuid AND ${COUNTED_SALE} AND ${notFamily}
      GROUP BY ow.id HAVING count(DISTINCT o.phone) >= ${MIN_PAIRING_CUSTOMERS}
      ORDER BY count(DISTINCT o.phone) DESC, max(o."placedAt") DESC, lower(ow.title), ow.id
      LIMIT ${SHELF_CANDIDATES}`,
  ]);
  const [shelf, together] = await Promise.all([
    workCards(
      db,
      byCustomer.map((p) => p.workId),
      visibleIds,
    ),
    workCards(
      db,
      inOrder.map((p) => p.workId),
      visibleIds,
    ),
  ]);
  return {
    alsoBought: shelf.slice(0, SHELF_SIZE),
    together: together.filter((w) => w.edition.availability.canBuy).slice(0, TOGETHER_SIZE),
  };
}

/** Authors whose books an author's customers bought too, each with a page of their own. Null for no author page. */
export async function alsoLike(db: PrismaClient, slug: string, visibleIds: string[]): Promise<AlsoLike | null> {
  const authored = (c: Prisma.Sql) => sql`EXISTS (
    SELECT 1 FROM "WorkContributor" vwc JOIN "Work" w ON w.id = vwc."workId"
    WHERE vwc."contributorId" = ${c} AND vwc.role = 'AUTHOR' AND ${visibleWork('w', visibleIds)})`;
  const [author] = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM "Contributor" c WHERE c.slug = ${slug} AND ${authored(sql`c.id`)}`;
  if (!author) return null;
  const authors = await db.$queryRaw<AlsoLike['authors']>`
    WITH buyers AS (
      SELECT DISTINCT o.phone FROM "WorkContributor" wc
      JOIN "Edition" e ON e."workId" = wc."workId" JOIN "OrderItem" i ON i."editionId" = e.id
      JOIN "Order" o ON o.id = i."orderId"
      WHERE wc."contributorId" = ${author.id}::uuid AND wc.role = 'AUTHOR' AND ${COUNTED_SALE})
    SELECT c.slug, c.name, c."nameUr", c."photoPath" FROM buyers b
    JOIN "Order" o ON o.phone = b.phone JOIN "OrderItem" i ON i."orderId" = o.id
    JOIN "Edition" e ON e.id = i."editionId"
    JOIN "WorkContributor" wc ON wc."workId" = e."workId" AND wc.role = 'AUTHOR'
    JOIN "Contributor" c ON c.id = wc."contributorId"
    WHERE ${COUNTED_SALE} AND c.id <> ${author.id}::uuid AND ${authored(sql`c.id`)}
    GROUP BY c.id HAVING count(DISTINCT o.phone) >= ${MIN_PAIRING_CUSTOMERS}
    ORDER BY count(DISTINCT o.phone) DESC, max(o."placedAt") DESC, lower(c.name), c.id
    LIMIT ${AUTHORS_SHOWN}`;
  return { authors };
}
