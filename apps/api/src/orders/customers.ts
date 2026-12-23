import { Prisma, type PrismaClient } from '@rp/db';
import { formatPakistaniMobile, paisaToRupees } from '@rp/shared';
import type {
  AdminCustomer,
  AdminCustomerList,
  AdminCustomersQuery,
  CustomerPrepay,
  PrepayInput,
} from '@rp/shared/admin-customers';
import { mustPayFirst, PREPAY_AFTER_REFUSALS, prepayRequired, staffChoiceHolds } from '@rp/shared/checkout';
import { ApiProblem } from '../errors';
import { search } from './admin-orders';
import { toCsv } from './csv';

// The customers list (design: admin/customers.html): every phone number that has ordered, with its orders summed. A
// shop this size has a few thousand customers at most, so each request groups the orders afresh (the phone index
// serves the search) rather than keeping a customers table in step with every order.

const PAGE_SIZE = 50;
const EXPORT_MAX = 20_000;

/**
 * One row per phone: name, city and email from the latest order; spend from the delivered ones; staff's prepay choice,
 * if any, and whether the number must pay first (`prepay`, as `prepayRequired` decides, for the summary).
 */
const CUSTOMERS = Prisma.sql`
  SELECT g.*, r."prepayOnly" AS "rulePrepay", r."refusedWhenSet" AS "ruleRefused", r."setAt" AS "ruleAt",
    u.name AS "ruleBy", n.note AS "noteText", n."updatedAt" AS "noteAt", nu.name AS "noteBy",
    CASE WHEN r.phone IS NOT NULL AND (r."prepayOnly" OR g.refused <= r."refusedWhenSet") THEN r."prepayOnly"
      ELSE g.refused >= ${PREPAY_AFTER_REFUSALS} END AS prepay
  FROM (
    SELECT phone,
      (array_agg("customerName" ORDER BY "placedAt" DESC))[1] AS name,
      (array_agg("shipCity" ORDER BY "placedAt" DESC))[1] AS city,
      (array_agg(email ORDER BY "placedAt" DESC) FILTER (WHERE email IS NOT NULL))[1] AS email,
      bool_or("userId" IS NOT NULL) AS account,
      count(*)::int AS orders,
      count(*) FILTER (WHERE "fulfilmentStatus" = 'DELIVERED')::int AS delivered,
      count(*) FILTER (WHERE "fulfilmentStatus" = 'RETURNED_TO_ORIGIN')::int AS refused,
      -- A parcel that came back closes its order too: counted as refused, not cancelled.
      count(*) FILTER (WHERE status = 'CANCELLED' AND "fulfilmentStatus" <> 'RETURNED_TO_ORIGIN')::int AS cancelled,
      coalesce(sum("totalPaisa") FILTER (WHERE "fulfilmentStatus" = 'DELIVERED'), 0)::bigint AS spent,
      min("placedAt") AS first,
      max("placedAt") AS last
    FROM "Order" GROUP BY phone
  ) g
  LEFT JOIN "PrepayRule" r ON r.phone = g.phone
  LEFT JOIN "User" u ON u.id = r."setByUserId"
  LEFT JOIN "CustomerNote" n ON n.phone = g.phone
  LEFT JOIN "User" nu ON nu.id = n."updatedById"`;

/** Staff's prepay choice as stored, with who made it. */
interface RuleColumns {
  rulePrepay: boolean | null;
  ruleRefused: number | null;
  ruleAt: Date | null;
  ruleBy: string | null;
}

/** Whether a number must pay first, and staff's choice while it holds. */
function prepayOf(refused: number, r: RuleColumns): CustomerPrepay {
  const choice = r.rulePrepay === null ? null : { prepayOnly: r.rulePrepay, refusedWhenSet: r.ruleRefused ?? 0 };
  return {
    on: prepayRequired(refused, choice),
    staff: staffChoiceHolds(refused, choice)
      ? { choice: choice.prepayOnly ? 'on' : 'lifted', by: r.ruleBy, at: r.ruleAt!.toISOString() }
      : null,
  };
}

interface Row extends RuleColumns {
  noteText: string | null;
  noteAt: Date | null;
  noteBy: string | null;
  phone: string;
  name: string;
  city: string;
  email: string | null;
  account: boolean;
  orders: number;
  delivered: number;
  refused: number;
  cancelled: number;
  spent: bigint;
  first: Date;
  last: Date;
}

const ORDER_BY: Record<AdminCustomersQuery['sort'], Prisma.Sql> = {
  recent: Prisma.sql`last DESC`,
  orders: Prisma.sql`orders DESC, last DESC`,
  spent: Prisma.sql`spent DESC, last DESC`,
};

/**
 * The search and filters as a condition on the grouped rows. A search finds orders the way the orders list does (an
 * order number, a phone, its last digits, a name), then shows their customers whole.
 */
async function matching(db: PrismaClient, q: AdminCustomersQuery): Promise<Prisma.Sql> {
  const conds: Prisma.Sql[] = [];
  if (q.q) {
    const found = await db.order.findMany({ where: search(q.q), select: { phone: true }, distinct: ['phone'] });
    conds.push(Prisma.sql`phone = ANY(${found.map((o) => o.phone)}::text[])`);
  }
  if (q.city) conds.push(Prisma.sql`lower(city) = lower(${q.city})`);
  if (q.refused) conds.push(Prisma.sql`refused > 0`);
  if (q.account) conds.push(q.account === 'yes' ? Prisma.sql`account` : Prisma.sql`NOT account`);
  return conds.length ? Prisma.join(conds, ' AND ') : Prisma.sql`TRUE`;
}

const customer = (r: Row): AdminCustomer => ({
  phone: r.phone,
  name: r.name,
  city: r.city,
  email: r.email,
  account: r.account,
  orders: r.orders,
  delivered: r.delivered,
  refused: r.refused,
  cancelled: r.cancelled,
  spentPaisa: Number(r.spent),
  firstOrderAt: r.first.toISOString(),
  lastOrderAt: r.last.toISOString(),
  prepay: prepayOf(r.refused, r),
  note: r.noteText === null ? null : { text: r.noteText, by: r.noteBy, at: r.noteAt!.toISOString() },
});

export async function listCustomers(db: PrismaClient, q: AdminCustomersQuery): Promise<AdminCustomerList> {
  const where = await matching(db, q);
  const [rows, [counts]] = await Promise.all([
    db.$queryRaw<Row[]>`
      WITH c AS (${CUSTOMERS}) SELECT * FROM c WHERE ${where}
      ORDER BY ${ORDER_BY[q.sort]}, phone LIMIT ${PAGE_SIZE} OFFSET ${(q.page - 1) * PAGE_SIZE}`,
    // The page's total and the whole shop's summary in one pass.
    db.$queryRaw<{ total: number; customers: number; withAccount: number; refused: number; prepayOnly: number }[]>`
      WITH c AS (${CUSTOMERS})
      SELECT count(*) FILTER (WHERE ${where})::int AS total, count(*)::int AS customers,
        count(*) FILTER (WHERE account)::int AS "withAccount", count(*) FILTER (WHERE refused > 0)::int AS refused,
        count(*) FILTER (WHERE prepay)::int AS "prepayOnly"
      FROM c`,
  ]);
  const { total, ...summary } = counts ?? { total: 0, customers: 0, withAccount: 0, refused: 0, prepayOnly: 0 };
  return { items: rows.map(customer), total, page: q.page, pageCount: Math.ceil(total / PAGE_SIZE), summary };
}

/** Pakistan's day, `2026-12-01`. */
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' });

/** The list as CSV, every page of it, in the list's order. Days in Pakistan; spend in rupees. */
export async function exportCustomers(db: PrismaClient, q: AdminCustomersQuery): Promise<string> {
  const rows = await db.$queryRaw<Row[]>`
    WITH c AS (${CUSTOMERS}) SELECT * FROM c WHERE ${await matching(db, q)}
    ORDER BY ${ORDER_BY[q.sort]}, phone LIMIT ${EXPORT_MAX}`;
  return toCsv([
    [
      'Customer',
      'Phone',
      'Email',
      'City',
      'Account',
      'Orders',
      'Delivered',
      'Refused',
      'Cancelled',
      'Spent (Rs)',
      'First order',
      'Last order',
      'Prepay only',
    ],
    ...rows.map((r) => [
      r.name,
      formatPakistaniMobile(r.phone),
      r.email,
      r.city,
      r.account ? 'Yes' : 'No',
      r.orders,
      r.delivered,
      r.refused,
      r.cancelled,
      paisaToRupees(Number(r.spent)),
      DAY.format(r.first),
      DAY.format(r.last),
      prepayOf(r.refused, r).on ? 'Yes' : 'No',
    ]),
  ]);
}

/**
 * Staff put a number on prepay, or lift it. Kept only while it differs from the 2-refusal rule: a choice the rule would
 * make anyway drops staff's. A lift records the refusals staff saw, and covers those only: the choice is refused if
 * another parcel came back since. Counted and saved under the number's own lock (checkout takes it too), so an order
 * placed meanwhile sees one or the other.
 */
export async function setPrepay(db: PrismaClient, { phone, prepayOnly, refused: shown }: PrepayInput, staffId: string) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`order-phone:${phone}`}))`;
    const refused = await tx.order.count({ where: { phone, fulfilmentStatus: 'RETURNED_TO_ORIGIN' } });
    if (refused !== shown) {
      throw new ApiProblem(
        409,
        'PREPAY_CHANGED',
        'Another parcel to this number came back since you opened it. Check it again, then choose.',
      );
    }
    if (prepayOnly === mustPayFirst(refused)) {
      await tx.prepayRule.deleteMany({ where: { phone } });
      return;
    }
    const rule = { prepayOnly, refusedWhenSet: refused, setByUserId: staffId, setAt: new Date() };
    await tx.prepayRule.upsert({ where: { phone }, create: { phone, ...rule }, update: rule });
  });
  return { phone, prepay: await prepayFor(db, phone) };
}

/** One number's prepay state, as the customers list shows it. */
async function prepayFor(db: PrismaClient, phone: string): Promise<CustomerPrepay> {
  const [refused, rule] = await Promise.all([
    db.order.count({ where: { phone, fulfilmentStatus: 'RETURNED_TO_ORIGIN' } }),
    db.prepayRule.findUnique({ where: { phone }, include: { setBy: { select: { name: true } } } }),
  ]);
  return prepayOf(refused, {
    rulePrepay: rule?.prepayOnly ?? null,
    ruleRefused: rule?.refusedWhenSet ?? null,
    ruleAt: rule?.setAt ?? null,
    ruleBy: rule?.setBy?.name ?? null,
  });
}
