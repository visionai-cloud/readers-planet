import { Prisma, type PrismaClient } from '@rp/db';
import { formatPakistaniMobile, formatPKR, normalizePakistaniMobile, paisaToRupees } from '@rp/shared';
import {
  allowedActions,
  CALL_OUTCOME_LABELS,
  type AdminOrder,
  type AdminOrderSummary,
  type CallInput,
  type CallOutcome,
  type AdminOrderList,
  type AdminOrdersQuery,
  type AdminZone,
  type ZoneInput,
} from '@rp/shared/admin-orders';
import { cityKey, orderLabel, prepayRequired, type StaffPrepayChoice } from '@rp/shared/checkout';
import { payDeadline } from '@rp/shared/payments';
import { ApiProblem } from '../errors';
import { toCsv } from './csv';
import { noteView } from './customer-notes';

// Staff's work on orders: lists to work from, one order in full, and the steps it goes through (confirm with the
// customer, ship, deliver or mark returned; or cancel before it ships). Every step is one conditional update, so two staff acting at
// once can't both move an order, and a cancelled order puts its stock back exactly once.

const PAGE_SIZE = 50;
/** The order number column is a 32-bit integer. */
const MAX_ORDER_NUMBER = 2_147_483_646;
const CHANGED = () => new ApiProblem(409, 'ORDER_CHANGED', 'This order changed since you opened it. Reload to see it.');
const NOT_FOUND = () => new ApiProblem(404, 'NOT_FOUND', 'Order not found');

const VIEWS: Record<AdminOrdersQuery['view'], { where: Prisma.OrderWhereInput; oldestFirst: boolean }> = {
  // Cash on delivery: call the customer. Bank transfer: check the receipt.
  'to-confirm': { where: { status: 'PENDING_CONFIRMATION', paymentMethod: 'COD' }, oldestFirst: true },
  // Bank transfer not paid yet (never sent, or the receipt rejected): their stock is held.
  'awaiting-payment': {
    where: { status: 'PENDING_CONFIRMATION', paymentMethod: 'BANK_TRANSFER', paymentStatus: 'UNPAID' },
    oldestFirst: true,
  },
  'to-verify': {
    where: { status: 'PENDING_CONFIRMATION', paymentStatus: 'AWAITING_VERIFICATION' },
    oldestFirst: true,
  },
  'to-ship': { where: { status: 'CONFIRMED', fulfilmentStatus: 'UNFULFILLED' }, oldestFirst: true },
  shipped: { where: { status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' }, oldestFirst: true },
  all: { where: {}, oldestFirst: false },
};

/** Pakistan's midnight starting a day (`2026-12-01`), whatever the server's time zone. */
const pakistanDay = (day: string) => new Date(`${day}T00:00:00+05:00`);
const ONE_DAY = 24 * 60 * 60 * 1000;

/** The lists' filters (design: orders.html): how it's paid, the city (any case), the days placed in Pakistan. */
function filters(q: AdminOrdersQuery): Prisma.OrderWhereInput {
  return {
    ...(q.payment ? { paymentMethod: q.payment } : {}),
    ...(q.city ? { shipCity: { equals: q.city, mode: 'insensitive' as const } } : {}),
    ...(q.from || q.to
      ? {
          placedAt: {
            ...(q.from ? { gte: pakistanDay(q.from) } : {}),
            ...(q.to ? { lt: new Date(pakistanDay(q.to).getTime() + ONE_DAY) } : {}),
          },
        }
      : {}),
  };
}

/** A list's order: its own (oldest first for the working lists), unless staff chose one. */
const orderOf = (q: AdminOrdersQuery) =>
  ({ placedAt: (q.sort ? q.sort === 'oldest' : VIEWS[q.view].oldestFirst) ? 'asc' : 'desc' }) as const;

/**
 * An order number (`RP-10532`, `10532`), a phone number in any form (`0300 1234567`, `300 1234567`, `+92…`), its last
 * digits (`4567`), or part of a name.
 */
export function search(q: string): Prisma.OrderWhereInput {
  const compact = q.replace(/[\s-]/g, '');
  const prefixed = /^rp-?(\d{1,10})$/i.exec(compact);
  // Beyond the column's range: no such order (rather than a database error).
  if (prefixed) return { number: Math.min(Number(prefixed[1]), MAX_ORDER_NUMBER + 1) };
  const phone = normalizePakistaniMobile(q) ?? (/^3\d{9}$/.test(compact) ? `+92${compact}` : null);
  if (phone) return { phone };
  // Digits: an order number, or the end of a phone number.
  if (/^\d{3,9}$/.test(compact)) return { OR: [{ number: Number(compact) }, { phone: { endsWith: compact } }] };
  return { customerName: { contains: q, mode: 'insensitive' } };
}

/** How many orders wait in each working list, in one pass over the orders still in progress. */
export async function orderCounts(db: PrismaClient): Promise<AdminOrderList['counts']> {
  const [row] = await db.$queryRaw<
    { toConfirm: number; toVerify: number; awaitingPayment: number; toShip: number; shipped: number }[]
  >`
    SELECT count(*) FILTER (WHERE status = 'PENDING_CONFIRMATION' AND "paymentMethod" = 'COD')::int AS "toConfirm",
           count(*) FILTER (WHERE status = 'PENDING_CONFIRMATION' AND "paymentStatus" = 'AWAITING_VERIFICATION')::int
             AS "toVerify",
           count(*) FILTER (WHERE status = 'PENDING_CONFIRMATION' AND "paymentMethod" = 'BANK_TRANSFER'
             AND "paymentStatus" = 'UNPAID')::int AS "awaitingPayment",
           count(*) FILTER (WHERE status = 'CONFIRMED' AND "fulfilmentStatus" = 'UNFULFILLED')::int AS "toShip",
           count(*) FILTER (WHERE status = 'CONFIRMED' AND "fulfilmentStatus" = 'SHIPPED')::int AS "shipped"
    FROM "Order" WHERE status IN ('PENDING_CONFIRMATION', 'CONFIRMED')`;
  return row ?? { toConfirm: 0, toVerify: 0, awaitingPayment: 0, toShip: 0, shipped: 0 };
}

/** An order as the admin's lists show it. */
export const orderSummary = (o: Prisma.OrderGetPayload<{ include: { items: { select: { quantity: true } } } }>) => ({
  id: o.id,
  number: o.number,
  placedAt: o.placedAt.toISOString(),
  customerName: o.customerName,
  phone: o.phone,
  city: o.shipCity,
  totalPaisa: o.totalPaisa,
  itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
  giftWrap: o.giftWrap,
  status: o.status,
  fulfilmentStatus: o.fulfilmentStatus,
  paymentMethod: o.paymentMethod,
  paymentStatus: o.paymentStatus,
});

/** The most rows one export takes: years of orders for a shop this size, and a file Excel opens at once. */
const EXPORT_MAX = 20_000;

/** `PENDING_CONFIRMATION` → `Pending confirmation`. */
const words = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ');
const PAID_BY: Record<string, string> = { COD: 'Cash on delivery', BANK_TRANSFER: 'Bank transfer' };
const KARACHI = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * A list of orders as CSV (design: orders.html, Export CSV): the same list and search as the page, every page of it,
 * oldest or newest first as the list is. Times in Pakistan; totals in rupees.
 */
export async function exportOrders(db: PrismaClient, q: AdminOrdersQuery): Promise<string> {
  const rows = await db.order.findMany({
    where: { ...VIEWS[q.view].where, ...filters(q), ...(q.q ? search(q.q) : {}) },
    orderBy: orderOf(q),
    take: EXPORT_MAX,
    include: { items: { select: { quantity: true } } },
  });
  return toCsv([
    ['Order', 'Placed', 'Customer', 'Phone', 'City', 'Books', 'Total (Rs)', 'Payment', 'Paid', 'Status', 'Delivery'],
    ...rows.map((o) => [
      orderLabel(o.number),
      KARACHI.format(o.placedAt).replace(',', ''),
      o.customerName,
      formatPakistaniMobile(o.phone),
      o.shipCity,
      o.items.reduce((n, i) => n + i.quantity, 0),
      paisaToRupees(o.totalPaisa),
      PAID_BY[o.paymentMethod] ?? words(o.paymentMethod),
      words(o.paymentStatus),
      words(o.status),
      words(o.fulfilmentStatus),
    ]),
  ]);
}

export async function listOrders(db: PrismaClient, q: AdminOrdersQuery): Promise<AdminOrderList> {
  const where: Prisma.OrderWhereInput = { ...VIEWS[q.view].where, ...filters(q), ...(q.q ? search(q.q) : {}) };
  const [rows, total, counts] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: orderOf(q),
      skip: (q.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { items: { select: { quantity: true } } },
    }),
    db.order.count({ where }),
    orderCounts(db),
  ]);
  // The calls and the customer's history: the COD confirmation list's columns only.
  const queue = q.view === 'to-confirm' ? await queueOf(db, rows) : new Map();
  return {
    items: rows.map((o) => ({ ...orderSummary(o), queue: queue.get(o.id) })),
    total,
    page: q.page,
    pageCount: Math.ceil(total / PAGE_SIZE),
    counts,
  };
}

/** What an order's own page shows: its lines, shipments, payments and timeline. */
const IN_FULL = {
  items: { orderBy: { id: 'asc' } },
  shipments: { orderBy: { bookedAt: 'asc' } },
  payments: { orderBy: { createdAt: 'asc' } },
  events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
  coupon: { select: { code: true } },
} satisfies Prisma.OrderInclude;
type FullOrder = Prisma.OrderGetPayload<{ include: typeof IN_FULL }>;

/**
 * Orders in full, however many: who did each step, and each customer's other orders by the same number (design:
 * order-detail.html: staff weigh a COD order by them), with staff's prepay choices, in three queries for them all.
 */
async function inFull(db: PrismaClient, orders: FullOrder[]): Promise<AdminOrder[]> {
  if (orders.length === 0) return [];
  const actorIds = [...new Set(orders.flatMap((o) => o.events.flatMap((e) => (e.actorUserId ? [e.actorUserId] : []))))];
  const numbers = [...new Set(orders.map((o) => o.phone))];
  const [users, phones, choices, notes] = await Promise.all([
    db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }),
    db.$queryRaw<{ phone: string; orders: number; delivered: number; refused: number; cancelled: number }[]>`
      SELECT phone, count(*)::int AS orders,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'DELIVERED')::int AS delivered,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS refused,
        -- A parcel that came back closes its order too: counted as refused, not cancelled.
        count(*) FILTER (WHERE status = 'CANCELLED' AND "fulfilmentStatus" <> 'RETURNED_TO_ORIGIN')::int AS cancelled
      FROM "Order" WHERE phone = ANY(${numbers}::text[]) GROUP BY phone`,
    prepayChoices(db, numbers),
    db.customerNote.findMany({
      where: { phone: { in: numbers } },
      include: { updatedBy: { select: { name: true } } },
    }),
  ]);
  const actors = new Map(users.map((u) => [u.id, u.name]));
  const notesByPhone = new Map(notes.map((n) => [n.phone, noteView(n)]));
  const byPhone = new Map(phones.map((p) => [p.phone, p]));
  return orders.map((o) => {
    const p = byPhone.get(o.phone) ?? { orders: 1, delivered: 0, refused: 0, cancelled: 0 };
    // The number's orders less this one.
    const history = {
      orders: p.orders - 1,
      delivered: p.delivered - (o.fulfilmentStatus === 'DELIVERED' ? 1 : 0),
      refused: p.refused - (o.fulfilmentStatus === 'RETURNED_TO_ORIGIN' ? 1 : 0),
      cancelled: p.cancelled - (o.status === 'CANCELLED' && o.fulfilmentStatus !== 'RETURNED_TO_ORIGIN' ? 1 : 0),
      // From all the number's refusals, this order's too.
      prepay: prepayRequired(p.refused, choices.get(o.phone) ?? null),
    };
    return adminOrder(o, actors, history, notesByPhone.get(o.phone) ?? null);
  });
}

export async function getOrder(db: PrismaClient, id: string): Promise<AdminOrder | null> {
  const o = await db.order.findUnique({ where: { id }, include: IN_FULL });
  return o ? (await inFull(db, [o]))[0]! : null;
}

function adminOrder(
  o: FullOrder,
  actors: Map<string, string>,
  history: AdminOrder['history'],
  staffNote: AdminOrder['staffNote'],
): AdminOrder {
  return {
    id: o.id,
    number: o.number,
    placedAt: o.placedAt.toISOString(),
    payBy: o.payBy?.toISOString() ?? null,
    customerName: o.customerName,
    phone: o.phone,
    email: o.email,
    city: o.shipCity,
    address: { city: o.shipCity, area: o.shipArea, line1: o.shipLine1, landmark: o.shipLandmark },
    customerNote: o.customerNote,
    staffNote,
    totalPaisa: o.totalPaisa,
    subtotalPaisa: o.subtotalPaisa,
    shippingPaisa: o.shippingPaisa,
    giftWrap: o.giftWrap,
    giftWrapPaisa: o.giftWrapPaisa,
    discountPaisa: o.discountPaisa,
    discountCode: o.coupon?.code ?? null,
    itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
    status: o.status,
    fulfilmentStatus: o.fulfilmentStatus,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    confirmedAt: o.confirmedAt?.toISOString() ?? null,
    cancelledAt: o.cancelledAt?.toISOString() ?? null,
    items: o.items.map((i) => ({
      id: i.id,
      editionId: i.editionId,
      title: i.title,
      formatLabel: i.formatLabel,
      isbn13: i.isbn13,
      quantity: i.quantity,
      unitPricePaisa: i.unitPricePaisa,
      lineTotalPaisa: i.lineTotalPaisa,
      stockTaken: i.stockTaken,
    })),
    shipments: o.shipments.map((s) => ({
      id: s.id,
      courier: s.courier,
      trackingNo: s.trackingNo,
      status: s.status,
      bookedAt: s.bookedAt.toISOString(),
    })),
    payments: o.payments.map((p) => ({
      id: p.id,
      method: p.method,
      status: p.status,
      amountPaisa: p.amountPaisa,
      createdAt: p.createdAt.toISOString(),
      hasReceipt: p.receiptPath != null,
    })),
    events: o.events.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      by: e.actorUserId ? (actors.get(e.actorUserId) ?? 'Former staff member') : null,
      at: e.createdAt.toISOString(),
    })),
    actions: allowedActions(o),
    history,
  };
}

type Tx = Prisma.TransactionClient;

/**
 * Moves an order on, if it is still where staff saw it (`from`): the update only matches then, so of two staff
 * acting at once, one wins and the other is told the order changed. `then` runs in the same transaction.
 */
async function step(
  db: PrismaClient,
  id: string,
  from: Prisma.OrderWhereInput,
  data: Prisma.OrderUpdateManyMutationInput,
  event: { type: string; message: string | null; actorUserId: string },
  then?: (tx: Tx) => Promise<void>,
) {
  await db.$transaction(async (tx) => {
    const moved = await tx.order.updateMany({ where: { id, ...from }, data });
    if (moved.count === 0) {
      throw (await tx.order.count({ where: { id } })) ? CHANGED() : NOT_FOUND();
    }
    await then?.(tx);
    await tx.orderEvent.create({ data: { orderId: id, ...event } });
  });
}

export const confirmOrder = (db: PrismaClient, id: string, staffId: string, note: string | null) =>
  step(
    db,
    id,
    { status: 'PENDING_CONFIRMATION', paymentMethod: 'COD' },
    { status: 'CONFIRMED', confirmedAt: new Date() },
    { type: 'confirmed', message: note, actorUserId: staffId },
  );

/**
 * The receipt staff opened (`paymentId`) still waits: it moves to `status`, or the order changed (a newer receipt came
 * in, or a colleague acted first) and nothing is saved.
 */
async function settleReceipt(
  tx: Prisma.TransactionClient,
  orderId: string,
  paymentId: string,
  data: Prisma.PaymentUpdateManyMutationInput,
) {
  const { count } = await tx.payment.updateMany({ where: { id: paymentId, orderId, status: 'PENDING' }, data });
  if (!count) throw CHANGED();
}

/** The transfer arrived: the payment is received and the order confirmed, in one step. */
export const verifyPayment = (db: PrismaClient, id: string, staffId: string, paymentId: string) =>
  step(
    db,
    id,
    { status: 'PENDING_CONFIRMATION', paymentMethod: 'BANK_TRANSFER', paymentStatus: 'AWAITING_VERIFICATION' },
    { status: 'CONFIRMED', confirmedAt: new Date(), paymentStatus: 'PAID' },
    { type: 'payment_verified', message: 'Payment received', actorUserId: staffId },
    (tx) =>
      settleReceipt(tx, id, paymentId, { status: 'SUCCEEDED', verifiedByUserId: staffId, verifiedAt: new Date() }),
  );

/** The receipt doesn't match a payment: the customer is told why and can send another, with the full time to pay. */
export const rejectPayment = (db: PrismaClient, id: string, staffId: string, paymentId: string, reason: string) =>
  step(
    db,
    id,
    { status: 'PENDING_CONFIRMATION', paymentStatus: 'AWAITING_VERIFICATION' },
    { paymentStatus: 'UNPAID', payBy: payDeadline(new Date()) },
    { type: 'payment_rejected', message: reason, actorUserId: staffId },
    (tx) => settleReceipt(tx, id, paymentId, { status: 'FAILED' }),
  );

/** The money of a paid, cancelled order went back to the customer. */
export const markRefunded = (db: PrismaClient, id: string, staffId: string) =>
  step(
    db,
    id,
    { status: 'CANCELLED', paymentStatus: 'PAID' },
    { paymentStatus: 'REFUNDED' },
    { type: 'refunded', message: null, actorUserId: staffId },
    async (tx) => {
      await tx.payment.updateMany({ where: { orderId: id, status: 'SUCCEEDED' }, data: { status: 'REFUNDED' } });
    },
  );

/**
 * Cancels an order that hasn't shipped, and puts back the copies it took from the shelf. A paid order is noted as
 * owing a refund (staff then mark it refunded); the cancel only goes through if the payment hasn't changed meanwhile.
 */
export async function cancelOrder(db: PrismaClient, id: string, staffId: string, reason: string) {
  const order = await db.order.findUnique({ where: { id }, select: { paymentStatus: true, totalPaisa: true } });
  if (!order) throw NOT_FOUND();
  // The transfer may have arrived: a cancel now would leave it unrecorded, with no refund owed.
  if (order.paymentStatus === 'AWAITING_VERIFICATION') {
    throw new ApiProblem(
      409,
      'RECEIPT_WAITING',
      'A receipt is waiting to be checked. Mark the payment received or reject the receipt first.',
    );
  }
  const paid = order.paymentStatus === 'PAID';
  await step(
    db,
    id,
    {
      status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED'] },
      fulfilmentStatus: 'UNFULFILLED',
      paymentStatus: order.paymentStatus,
    },
    { status: 'CANCELLED', cancelledAt: new Date() },
    {
      type: 'cancelled',
      message: paid ? `${reason} · Refund owed: ${formatPKR(order.totalPaisa)}` : reason,
      actorUserId: staffId,
    },
    (tx) => returnStock(tx, id),
  );
}

/** Puts back the copies a cancelled order took from the shelf. Call once, in the transaction that cancels it. */
export async function returnStock(tx: Tx, orderId: string) {
  // In edition order, as checkout locks them, so a cancel and a checkout can't deadlock.
  const items = await tx.orderItem.findMany({
    where: { orderId, stockTaken: { gt: 0 } },
    orderBy: { editionId: 'asc' },
  });
  for (const item of items) {
    await tx.edition.update({ where: { id: item.editionId }, data: { stockQty: { increment: item.stockTaken } } });
  }
}

/** Hands a confirmed order to the courier: one shipment for every line, carrying the cash to collect. */
export async function shipOrder(
  db: PrismaClient,
  id: string,
  staffId: string,
  { courier, trackingNo }: { courier: string; trackingNo: string | null },
) {
  try {
    await step(
      db,
      id,
      { status: 'CONFIRMED', fulfilmentStatus: 'UNFULFILLED' },
      { fulfilmentStatus: 'SHIPPED' },
      { type: 'shipped', message: [courier, trackingNo].filter(Boolean).join(' · '), actorUserId: staffId },
      async (tx) => {
        const order = await tx.order.findUniqueOrThrow({
          where: { id },
          select: { totalPaisa: true, paymentMethod: true, paymentStatus: true },
        });
        const shipment = await tx.shipment.create({
          data: {
            orderId: id,
            courier,
            trackingNo,
            codAmountPaisa: order.paymentMethod === 'COD' && order.paymentStatus === 'UNPAID' ? order.totalPaisa : 0,
          },
        });
        await tx.orderItem.updateMany({ where: { orderId: id }, data: { shipmentId: shipment.id } });
      },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const message = `Another shipment with ${courier} has this tracking number`;
      throw new ApiProblem(409, 'CONFLICT', message, [{ path: 'body.trackingNo', message }]);
    }
    throw error;
  }
}

/**
 * Several confirmed orders handed to one courier at once (design: orders.html's bulk actions), each its own step: one
 * that moved on meanwhile (or isn't ready) is skipped, not an error for the rest. Order numbers, in the order asked.
 */
export async function bulkShip(db: PrismaClient, ids: string[], staffId: string, courier: string) {
  const done = new Set<string>();
  for (const id of ids) {
    try {
      await shipOrder(db, id, staffId, { courier, trackingNo: null });
      done.add(id);
    } catch (error) {
      if (!(error instanceof ApiProblem && (error.code === 'ORDER_CHANGED' || error.code === 'NOT_FOUND'))) throw error;
    }
  }
  const numbers = new Map(
    (await db.order.findMany({ where: { id: { in: ids } }, select: { id: true, number: true } })).map((o) => [
      o.id,
      o.number,
    ]),
  );
  const known = ids.filter((id) => numbers.has(id));
  return {
    shipped: known.filter((id) => done.has(id)).map((id) => numbers.get(id)!),
    skipped: known.filter((id) => !done.has(id)).map((id) => numbers.get(id)!),
  };
}

/** Several orders in full (packing slips), in the order asked; unknown ones left out. */
export async function manyOrders(db: PrismaClient, ids: string[]): Promise<AdminOrder[]> {
  const found = await inFull(db, await db.order.findMany({ where: { id: { in: ids } }, include: IN_FULL }));
  const byId = new Map(found.map((o) => [o.id, o]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** Delivered: the order is complete, and for cash on delivery the cash is collected. */
export async function deliverOrder(db: PrismaClient, id: string, staffId: string) {
  // The payment method never changes, so reading it first is safe.
  const order = await db.order.findUnique({ where: { id }, select: { paymentMethod: true } });
  if (!order) throw NOT_FOUND();
  const cod = order.paymentMethod === 'COD';
  await step(
    db,
    id,
    { status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' },
    { status: 'COMPLETED', fulfilmentStatus: 'DELIVERED', ...(cod ? { paymentStatus: 'PAID' as const } : {}) },
    // Only cash on delivery is collected by the rider; an order paid online was paid before it shipped.
    { type: 'delivered', message: cod ? 'Cash collected' : null, actorUserId: staffId },
    async (tx) => {
      await tx.shipment.updateMany({
        where: { orderId: id, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
        data: { status: 'DELIVERED', deliveredAt: new Date() },
      });
    },
  );
}

/**
 * Puts every copy a returned parcel carried on the shelf: the ones taken from it when the order was placed, and the ones
 * ordered in for it (a shipment carries every line in full). Call once, in the transaction that marks it returned.
 */
async function restockParcel(tx: Tx, orderId: string) {
  // In edition order, as checkout locks them, so a return and a checkout can't deadlock.
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { editionId: 'asc' } });
  for (const item of items) {
    await tx.edition.update({ where: { id: item.editionId }, data: { stockQty: { increment: item.quantity } } });
  }
}

/**
 * The courier brought the parcel back (refused at the door, not home, a wrong address): the order closes, the copies it
 * carried go on the shelf, and the number counts a refusal (two, and it must pay first: `mustPayFirst`). Nothing
 * changes about payment: cash on delivery was never collected; a paid order's refund, if the shop makes one, is marked
 * on its own.
 */
export const returnOrder = (db: PrismaClient, id: string, staffId: string, reason: string) =>
  step(
    db,
    id,
    { status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' },
    { status: 'CANCELLED', cancelledAt: new Date(), fulfilmentStatus: 'RETURNED_TO_ORIGIN' },
    { type: 'returned', message: reason, actorUserId: staffId },
    async (tx) => {
      await tx.shipment.updateMany({
        where: { orderId: id, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
        data: { status: 'RETURNED_TO_ORIGIN' },
      });
      await restockParcel(tx, id);
    },
  );

/**
 * A confirmation call that didn't settle a COD order (no answer, call back later, wrong number), on its timeline with
 * who called: the COD queue counts them (design: cod-queue.html). Only while the order waits to be confirmed.
 */
export async function recordCall(db: PrismaClient, id: string, staffId: string, { outcome, note }: CallInput) {
  const label = CALL_OUTCOME_LABELS[outcome];
  // The order is held while it's checked and the call saved: a colleague confirming or cancelling it at the same time
  // waits for the call, or finishes first and the call is refused.
  await db.$transaction(async (tx) => {
    const [order] = await tx.$queryRaw<{ status: string; paymentMethod: string }[]>`
      SELECT status, "paymentMethod" FROM "Order" WHERE id = ${id}::uuid FOR UPDATE`;
    if (!order) throw NOT_FOUND();
    if (order.status !== 'PENDING_CONFIRMATION' || order.paymentMethod !== 'COD') throw CHANGED();
    await tx.orderEvent.create({
      data: {
        orderId: id,
        type: 'call',
        message: note ? `${label}: ${note}` : label,
        actorUserId: staffId,
        data: { outcome },
      },
    });
  });
}

/** Staff's prepay choices for these numbers, by number. */
async function prepayChoices(db: PrismaClient, phones: string[]): Promise<Map<string, StaffPrepayChoice>> {
  const rules = await db.prepayRule.findMany({
    where: { phone: { in: phones } },
    select: { phone: true, prepayOnly: true, refusedWhenSet: true },
  });
  return new Map(rules.map(({ phone, ...choice }) => [phone, choice]));
}

/** The lists' queue details for a page of orders: calls made, the last one, the customer's other orders. */
async function queueOf(
  db: PrismaClient,
  rows: { id: string; phone: string; status: string; fulfilmentStatus: string }[],
): Promise<Map<string, NonNullable<AdminOrderSummary['queue']>>> {
  if (rows.length === 0) return new Map();
  const numbers = [...new Set(rows.map((r) => r.phone))];
  const [calls, phones, choices] = await Promise.all([
    db.$queryRaw<{ orderId: string; calls: number; outcome: CallOutcome; at: Date }[]>`
      SELECT DISTINCT ON ("orderId") "orderId", count(*) OVER (PARTITION BY "orderId")::int AS calls,
        data->>'outcome' AS outcome, "createdAt" AS at
      FROM "OrderEvent" WHERE type = 'call' AND "orderId" = ANY(${rows.map((r) => r.id)}::uuid[])
      ORDER BY "orderId", "createdAt" DESC, id DESC`,
    db.$queryRaw<{ phone: string; orders: number; delivered: number; refused: number }[]>`
      SELECT phone, count(*)::int AS orders,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'DELIVERED')::int AS delivered,
        count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS refused
      FROM "Order" WHERE phone = ANY(${numbers}::text[]) GROUP BY phone`,
    prepayChoices(db, numbers),
  ]);
  const callOf = new Map(calls.map((c) => [c.orderId, c]));
  const byPhone = new Map(phones.map((p) => [p.phone, p]));
  return new Map(
    rows.map((r) => {
      const c = callOf.get(r.id);
      const p = byPhone.get(r.phone) ?? { orders: 1, delivered: 0, refused: 0 };
      // The phone's orders less this one.
      const history = {
        orders: p.orders - 1,
        delivered: p.delivered - (r.fulfilmentStatus === 'DELIVERED' ? 1 : 0),
        refused: p.refused - (r.fulfilmentStatus === 'RETURNED_TO_ORIGIN' ? 1 : 0),
        prepay: prepayRequired(p.refused, choices.get(r.phone) ?? null),
      };
      return [
        r.id,
        { calls: c?.calls ?? 0, lastCall: c ? { outcome: c.outcome, at: c.at.toISOString() } : null, history },
      ];
    }),
  );
}

export async function addNote(db: PrismaClient, id: string, staffId: string, message: string) {
  if (!(await db.order.count({ where: { id } }))) throw NOT_FOUND();
  await db.orderEvent.create({ data: { orderId: id, type: 'note', message, actorUserId: staffId } });
}

// Delivery zones.

const toZone = (z: AdminZone) => ({
  id: z.id,
  name: z.name,
  cities: z.cities,
  firstKgPaisa: z.firstKgPaisa,
  extraKgPaisa: z.extraKgPaisa,
  freeOverPaisa: z.freeOverPaisa,
  codAllowed: z.codAllowed,
  etaMinDays: z.etaMinDays,
  etaMaxDays: z.etaMaxDays,
  sortOrder: z.sortOrder,
});

export async function listZones(db: PrismaClient): Promise<AdminZone[]> {
  return (await db.shippingZone.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] })).map(toZone);
}

/** A zone's name is its own, its cities are in no other zone, and one zone at most covers every other city. */
async function checkZone(db: Prisma.TransactionClient, input: ZoneInput, id?: string) {
  const others = (await db.shippingZone.findMany()).filter((z) => z.id !== id);
  const conflict = (field: string, message: string) =>
    new ApiProblem(409, 'CONFLICT', message, [{ path: `body.${field}`, message }]);
  if (others.some((z) => z.name.toLowerCase() === input.name.toLowerCase())) {
    throw conflict('name', 'Another zone has this name');
  }
  if (input.cities.length === 0) {
    const catchAll = others.find((z) => z.cities.length === 0);
    if (catchAll) throw conflict('cities', `${catchAll.name} already covers every city not listed in a zone`);
  }
  for (const city of input.cities) {
    const owner = others.find((z) => z.cities.some((c) => cityKey(c) === cityKey(city)));
    if (owner) {
      const name = owner.cities.find((c) => cityKey(c) === cityKey(city))!;
      throw conflict('cities', `${name} is already in ${owner.name}`);
    }
  }
}

/**
 * Zone changes one at a time (an advisory lock), so the rules checked above hold when two staff save at once; the
 * database's unique name is the last word.
 */
async function zoneChange<T>(db: PrismaClient, change: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('shipping-zones'))`;
      return change(tx);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const message = 'Another zone has this name';
      throw new ApiProblem(409, 'CONFLICT', message, [{ path: 'body.name', message }]);
    }
    throw error;
  }
}

export const createZone = (db: PrismaClient, input: ZoneInput): Promise<AdminZone> =>
  zoneChange(db, async (tx) => {
    await checkZone(tx, input);
    return toZone(await tx.shippingZone.create({ data: input }));
  });

export const updateZone = (db: PrismaClient, id: string, input: ZoneInput): Promise<AdminZone> =>
  zoneChange(db, async (tx) => {
    if (!(await tx.shippingZone.count({ where: { id } }))) throw new ApiProblem(404, 'NOT_FOUND', 'Zone not found');
    await checkZone(tx, input, id);
    return toZone(await tx.shippingZone.update({ where: { id }, data: input }));
  });

export async function deleteZone(db: PrismaClient, id: string) {
  const { count } = await db.shippingZone.deleteMany({ where: { id } });
  if (!count) throw new ApiProblem(404, 'NOT_FOUND', 'Zone not found');
}
