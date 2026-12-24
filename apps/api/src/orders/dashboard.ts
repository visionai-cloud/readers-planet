import type { PrismaClient } from '@rp/db';
import type { AdminDashboard } from '@rp/shared/admin-orders';
import { editionLabel } from '@rp/shared/edition';
import { orderCounts, orderSummary } from './admin-orders';

// The admin's home: today's orders and sales, the last two weeks, books running low, the newest orders, and the
// figures under them (design: admin index.html): COD confirmation rate, print jobs printing, orders waiting for stock,
// new customers. Days are
// Pakistan days, whatever time zone the server runs in. Cancelled orders never count.

const LOW_STOCK = 3;
const LATEST = 6;

export async function dashboard(db: PrismaClient): Promise<AdminDashboard> {
  const [totals, daily, low, latest, more, printing] = await Promise.all([
    db.$queryRaw<
      { todayOrders: number; todaySales: bigint | null; avg30: number | null; returned: number; sent: number }[]
    >`
      -- Sales leave cancelled orders out; parcels sent count the returned ones, which are cancelled too.
      SELECT
        count(*) FILTER (WHERE status <> 'CANCELLED'
          AND ("placedAt" AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date)::int
          AS "todayOrders",
        sum("totalPaisa") FILTER (WHERE status <> 'CANCELLED'
          AND ("placedAt" AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date)
          AS "todaySales",
        (round(avg("totalPaisa") FILTER (WHERE status <> 'CANCELLED') / 100) * 100)::int AS avg30,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS returned,
        count(*) FILTER (WHERE "fulfilmentStatus" IN ('SHIPPED', 'PARTIALLY_SHIPPED', 'DELIVERED', 'RETURNED_TO_ORIGIN'))::int
          AS sent
      FROM "Order" WHERE "placedAt" > now() - interval '30 days'`,
    db.$queryRaw<{ date: string; cod: number; online: number }[]>`
      WITH days AS (
        SELECT generate_series((now() AT TIME ZONE 'Asia/Karachi')::date - 13, (now() AT TIME ZONE 'Asia/Karachi')::date,
          interval '1 day')::date AS day
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
        count(o.id) FILTER (WHERE o."paymentMethod" = 'COD')::int AS cod,
        count(o.id) FILTER (WHERE o."paymentMethod" <> 'COD')::int AS online
      FROM days d LEFT JOIN "Order" o
        ON (o."placedAt" AT TIME ZONE 'Asia/Karachi')::date = d.day AND o.status <> 'CANCELLED'
      GROUP BY d.day ORDER BY d.day`,
    db.$queryRaw<
      {
        editionId: string;
        workId: string;
        title: string;
        format: string;
        languageCode: string;
        stockQty: number;
        sold7: number;
      }[]
    >`
      SELECT e.id AS "editionId", w.id AS "workId", w.title, e.format::text AS format, e."languageCode", e."stockQty",
        COALESCE((SELECT sum(oi.quantity) FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
          WHERE oi."editionId" = e.id AND o.status IN ('CONFIRMED', 'COMPLETED')
            AND o."placedAt" > now() - interval '7 days'), 0)::int AS sold7
      FROM "Edition" e JOIN "Work" w ON w.id = e."workId"
      WHERE e."isActive" AND w."isActive" AND e.supply = 'STOCKED' AND e."stockQty" <= ${LOW_STOCK}
      ORDER BY sold7 DESC, e."stockQty" ASC, w.title
      LIMIT 6`,
    db.order.findMany({
      orderBy: { placedAt: 'desc' },
      take: LATEST,
      include: { items: { select: { quantity: true } } },
    }),
    // COD orders of the last 30 days that staff have decided (confirmed, or cancelled before confirming); orders still
    // to be sent with a book to order in (fewer copies taken from stock than bought); customers who signed up today.
    db.$queryRaw<{ codConfirmed: number; codDecided: number; awaitingStock: number; newCustomers: number }[]>`
      SELECT
        (SELECT count(*) FILTER (WHERE "confirmedAt" IS NOT NULL) FROM "Order"
          WHERE "paymentMethod" = 'COD' AND status <> 'PENDING_CONFIRMATION'
            AND "placedAt" > now() - interval '30 days')::int AS "codConfirmed",
        (SELECT count(*) FROM "Order"
          WHERE "paymentMethod" = 'COD' AND status <> 'PENDING_CONFIRMATION'
            AND "placedAt" > now() - interval '30 days')::int AS "codDecided",
        (SELECT count(*) FROM "Order" o
          WHERE o.status <> 'CANCELLED' AND o."fulfilmentStatus" IN ('UNFULFILLED', 'PARTIALLY_SHIPPED')
            AND EXISTS (SELECT 1 FROM "OrderItem" oi WHERE oi."orderId" = o.id AND oi."stockTaken" < oi.quantity)
        )::int AS "awaitingStock",
        (SELECT count(*) FROM "User" WHERE role = 'CUSTOMER'
          AND ("createdAt" AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date)::int
          AS "newCustomers"`,
    db.printJob.count({ where: { status: 'PRINTING' } }),
  ]);
  const m = more[0]!;
  const t = totals[0]!;
  return {
    today: { orders: t.todayOrders, salesPaisa: Number(t.todaySales ?? 0) },
    averageOrderPaisa: t.avg30,
    returnedPercent: t.sent > 0 ? Math.round((t.returned / t.sent) * 1000) / 10 : null,
    daily,
    lowStock: low.map(({ format, languageCode, ...e }) => ({
      ...e,
      label: editionLabel(format as Parameters<typeof editionLabel>[0], languageCode),
    })),
    latest: latest.map(orderSummary),
    codConfirmedPercent: m.codDecided > 0 ? Math.round((m.codConfirmed / m.codDecided) * 1000) / 10 : null,
    printing,
    awaitingStock: m.awaitingStock,
    newCustomers: m.newCustomers,
  };
}

/**
 * What waits for staff, for the admin's sidebar and home: the order queues, new book requests, print jobs whose
 * files have arrived to be checked (a job whose upload never came isn't staff's to check yet), and reviews to check.
 */
export async function waitingCounts(db: PrismaClient) {
  const [orders, newRequests, printToCheck, reviewsToCheck] = await Promise.all([
    orderCounts(db),
    db.bookRequest.count({ where: { status: 'NEW' } }),
    db.printJob.count({ where: { status: 'RECEIVED', interiorPath: { not: null } } }),
    db.review.count({ where: { status: 'PENDING' } }),
  ]);
  return { ...orders, newRequests, printToCheck, reviewsToCheck };
}
