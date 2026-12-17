import type { PrismaClient } from '@rp/db';
import type { AdminDashboard } from '@rp/shared/admin-orders';
import { editionLabel } from '@rp/shared/edition';
import { orderCounts, orderSummary } from './admin-orders';

// The admin's home: today's orders and sales, the last two weeks, books running low, and the newest orders. Days are
// Pakistan days, whatever time zone the server runs in. Cancelled orders never count.

const LOW_STOCK = 3;
const LATEST = 6;

export async function dashboard(db: PrismaClient): Promise<AdminDashboard> {
  const [totals, daily, low, latest] = await Promise.all([
    db.$queryRaw<
      { todayOrders: number; todaySales: bigint | null; avg30: number | null; returned: number; sent: number }[]
    >`
      SELECT
        count(*) FILTER (WHERE ("placedAt" AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date)::int
          AS "todayOrders",
        sum("totalPaisa") FILTER (WHERE ("placedAt" AT TIME ZONE 'Asia/Karachi')::date = (now() AT TIME ZONE 'Asia/Karachi')::date)
          AS "todaySales",
        (round(avg("totalPaisa") / 100) * 100)::int AS avg30,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS returned,
        count(*) FILTER (WHERE "fulfilmentStatus" IN ('SHIPPED', 'PARTIALLY_SHIPPED', 'DELIVERED', 'RETURNED_TO_ORIGIN'))::int
          AS sent
      FROM "Order" WHERE status <> 'CANCELLED' AND "placedAt" > now() - interval '30 days'`,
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
  ]);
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
  };
}

/**
 * What waits for staff, for the admin's sidebar and home: the order queues, new book requests, and print jobs whose
 * files have arrived to be checked (a job whose upload never came isn't staff's to check yet).
 */
export async function waitingCounts(db: PrismaClient) {
  const [orders, newRequests, printToCheck] = await Promise.all([
    orderCounts(db),
    db.bookRequest.count({ where: { status: 'NEW' } }),
    db.printJob.count({ where: { status: 'RECEIVED', interiorPath: { not: null } } }),
  ]);
  return { ...orders, newRequests, printToCheck };
}
