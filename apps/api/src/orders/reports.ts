import { Prisma, type PrismaClient } from '@rp/db';
import type { PaymentMethod } from '@rp/shared/checkout';
import { MIN_CITY_SENT, reportRanges, type AdminReport, type DayRange, type ReportPeriod } from '@rp/shared/reports';

// The admin's Reports (design: admin/reports.html): a period's orders against the period before, by the day each was
// placed (Pakistan days). Orders count as the dashboard counts them: not cancelled (a refused parcel's order is
// cancelled too). Print-on-demand sales count by the day a job was paid.

const { sql } = Prisma;
const TOP_BOOKS = 10;

/** Today in Pakistan, YYYY-MM-DD. */
export const pakistanToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());

/** A timestamp column within a range of Pakistan days (as bounds, so its index can serve). */
const within = (column: Prisma.Sql, r: DayRange) =>
  sql`${column} >= (${r.from}::date::timestamp AT TIME ZONE 'Asia/Karachi')
    AND ${column} < ((${r.to}::date + 1)::timestamp AT TIME ZONE 'Asia/Karachi')`;

/** Parcels that left the shop: on their way, delivered, or brought back. */
const SENT = sql`"fulfilmentStatus" IN ('SHIPPED', 'PARTIALLY_SHIPPED', 'DELIVERED', 'RETURNED_TO_ORIGIN')`;

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

export async function adminReport(
  db: PrismaClient,
  period: ReportPeriod,
  today = pakistanToday(),
): Promise<AdminReport> {
  const { current, previous } = reportRanges(period, today);
  const placedNow = within(sql`"placedAt"`, current);
  const placedBefore = within(sql`"placedAt"`, previous);
  const both = sql`"placedAt" >= (${previous.from}::date::timestamp AT TIME ZONE 'Asia/Karachi')
    AND "placedAt" < ((${current.to}::date + 1)::timestamp AT TIME ZONE 'Asia/Karachi')`;

  const [figures, print, funnel, payments, cities, books] = await Promise.all([
    db.$queryRaw<
      {
        ordersNow: number;
        ordersBefore: number;
        salesNow: bigint;
        salesBefore: bigint;
        sentNow: number;
        sentBefore: number;
        returnedNow: number;
        returnedBefore: number;
      }[]
    >`
      SELECT
        count(*) FILTER (WHERE status <> 'CANCELLED' AND ${placedNow})::int AS "ordersNow",
        count(*) FILTER (WHERE status <> 'CANCELLED' AND ${placedBefore})::int AS "ordersBefore",
        COALESCE(sum("totalPaisa") FILTER (WHERE status <> 'CANCELLED' AND ${placedNow}), 0)::bigint AS "salesNow",
        COALESCE(sum("totalPaisa") FILTER (WHERE status <> 'CANCELLED' AND ${placedBefore}), 0)::bigint AS "salesBefore",
        count(*) FILTER (WHERE ${SENT} AND ${placedNow})::int AS "sentNow",
        count(*) FILTER (WHERE ${SENT} AND ${placedBefore})::int AS "sentBefore",
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN' AND ${placedNow})::int AS "returnedNow",
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN' AND ${placedBefore})::int AS "returnedBefore"
      FROM "Order" WHERE ${both}`,
    db.$queryRaw<{ now: bigint; before: bigint }[]>`
      SELECT
        COALESCE(sum(COALESCE("finalPaisa", "quotedPaisa")) FILTER (WHERE ${within(sql`"paidAt"`, current)}), 0)::bigint
          AS now,
        COALESCE(sum(COALESCE("finalPaisa", "quotedPaisa")) FILTER (WHERE ${within(sql`"paidAt"`, previous)}), 0)::bigint
          AS before
      FROM "PrintJob" WHERE "paidAt" IS NOT NULL`,
    db.$queryRaw<AdminReport['codFunnel'][]>`
      SELECT count(*)::int AS placed,
        count(*) FILTER (WHERE "confirmedAt" IS NOT NULL)::int AS confirmed,
        count(*) FILTER (WHERE ${SENT})::int AS shipped,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'DELIVERED')::int AS delivered,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS returned
      FROM "Order" WHERE "paymentMethod" = 'COD' AND ${placedNow}`,
    db.$queryRaw<{ method: PaymentMethod; orders: number }[]>`
      SELECT "paymentMethod"::text AS method, count(*)::int AS orders
      FROM "Order" WHERE status <> 'CANCELLED' AND ${placedNow}
      GROUP BY "paymentMethod" ORDER BY orders DESC, method`,
    db.$queryRaw<AdminReport['returnsByCity']>`
      SELECT min("shipCity") AS city, count(*)::int AS sent,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS returned
      FROM "Order" WHERE "paymentMethod" = 'COD' AND ${SENT} AND ${placedNow}
      GROUP BY lower(trim("shipCity")) HAVING count(*) >= ${MIN_CITY_SENT}
      ORDER BY count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::float / count(*) DESC,
        count(*) DESC, city`,
    db.$queryRaw<(Omit<AdminReport['topBooks'][number], 'salesPaisa'> & { salesPaisa: bigint })[]>`
      SELECT w.slug, w.title,
        (SELECT de."coverPath" FROM "Edition" de WHERE de."workId" = w.id
          ORDER BY de."isDefault" DESC, de."coverPath" IS NULL, de.id LIMIT 1) AS "coverPath",
        sum(i.quantity)::int AS copies, sum(i."lineTotalPaisa")::bigint AS "salesPaisa"
      FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id
      JOIN "Edition" e ON e.id = i."editionId" JOIN "Work" w ON w.id = e."workId"
      WHERE o.status <> 'CANCELLED' AND ${within(sql`o."placedAt"`, current)}
      GROUP BY w.id ORDER BY copies DESC, "salesPaisa" DESC, lower(w.title)
      LIMIT ${TOP_BOOKS}`,
  ]);
  const f = figures[0]!;
  const p = print[0]!;
  return {
    period,
    current,
    previous,
    sales: { now: Number(f.salesNow), before: Number(f.salesBefore) },
    orders: { now: f.ordersNow, before: f.ordersBefore },
    printSales: { now: Number(p.now), before: Number(p.before) },
    returned: { now: percent(f.returnedNow, f.sentNow), before: percent(f.returnedBefore, f.sentBefore) },
    codFunnel: funnel[0]!,
    payments,
    returnsByCity: cities,
    topBooks: books.map((b) => ({ ...b, salesPaisa: Number(b.salesPaisa) })),
  };
}
