import { Prisma, type PrismaClient } from '@rp/db';
import {
  couponDiscount,
  couponOffer,
  couponProblem,
  couponStatus,
  UNKNOWN_CODE,
  USED_BY_NUMBER,
  type AdminCoupon,
  type AdminCouponList,
  type CouponInput,
  type CouponRules,
} from '@rp/shared/coupons';
import type { QuoteCode } from '@rp/shared/checkout';
import { ApiProblem } from '../errors';

// Discount codes (design: admin/promotions.html): staff set them up; the cart's quote and the order apply one. A code's
// uses are the orders placed with it that weren't cancelled (a cancelled or returned order gives its use back).

type Db = PrismaClient | Prisma.TransactionClient;

const ONE_DAY = 24 * 60 * 60 * 1000;
/** Pakistan's midnight starting a day (`2027-01-31`), whatever the server's time zone. */
const pakistanDay = (day: string) => new Date(`${day}T00:00:00+05:00`);
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' });

const NOT_FOUND = () => new ApiProblem(404, 'NOT_FOUND', 'Discount code not found');

const WITH_CATEGORY = { category: { select: { id: true, name: true, path: true } } } satisfies Prisma.CouponInclude;
type CouponRow = Prisma.CouponGetPayload<{ include: typeof WITH_CATEGORY }>;

const rulesOf = (c: CouponRow): CouponRules => ({ ...c, categoryName: c.category?.name ?? null });
const NONE: Uses = { used: 0, orders: 0 };

/** Each code's uses (orders placed with it that weren't cancelled) and orders of any kind. */
type Uses = { used: number; orders: number };
async function usesOf(db: Db, ids: string[]): Promise<Map<string, Uses>> {
  if (ids.length === 0) return new Map();
  const rows = await db.$queryRaw<({ couponId: string } & Uses)[]>`
    SELECT "couponId", count(*) FILTER (WHERE status <> 'CANCELLED')::int AS used, count(*)::int AS orders
    FROM "Order" WHERE "couponId" = ANY(${ids}::uuid[]) GROUP BY "couponId"`;
  return new Map(rows.map(({ couponId, ...uses }) => [couponId, uses]));
}

function adminCoupon(c: CouponRow, { used, orders }: Uses, now: Date): AdminCoupon {
  return {
    id: c.id,
    code: c.code,
    kind: c.kind,
    percentOff: c.percentOff,
    amountOffPaisa: c.amountOffPaisa,
    minOrderPaisa: c.minOrderPaisa,
    category: c.category && { id: c.category.id, name: c.category.name },
    startsOn: c.startsAt && DAY.format(c.startsAt),
    // Works to the end of its last day.
    endsOn: c.endsAt && DAY.format(new Date(c.endsAt.getTime() - 1)),
    usageLimit: c.usageLimit,
    perCustomerLimit: c.perCustomerLimit,
    isActive: c.isActive,
    used,
    hasOrders: orders > 0,
    status: couponStatus(c, used, now),
    offer: couponOffer(rulesOf(c)),
  };
}

/** Every code, newest first, with its uses and whether it works now. */
export async function listCoupons(db: PrismaClient): Promise<AdminCouponList> {
  const coupons = await db.coupon.findMany({
    include: WITH_CATEGORY,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  const uses = await usesOf(
    db,
    coupons.map((c) => c.id),
  );
  const now = new Date();
  return { items: coupons.map((c) => adminCoupon(c, uses.get(c.id) ?? NONE, now)) };
}

async function couponData(db: PrismaClient, input: CouponInput) {
  if (input.categoryId && !(await db.category.count({ where: { id: input.categoryId } }))) {
    throw new ApiProblem(400, 'VALIDATION_FAILED', 'Choose a category', [
      { path: 'body.categoryId', message: 'Choose a category' },
    ]);
  }
  const { startsOn, endsOn, ...rest } = input;
  return {
    ...rest,
    startsAt: startsOn ? pakistanDay(startsOn) : null,
    endsAt: endsOn ? new Date(pakistanDay(endsOn).getTime() + ONE_DAY) : null,
  };
}

/** Another code already has this name. */
function codeTaken(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const message = 'Another discount code is called that';
    throw new ApiProblem(409, 'CONFLICT', message, [{ path: 'body.code', message }]);
  }
  throw error;
}

async function current(db: PrismaClient, id: string): Promise<AdminCoupon> {
  const c = await db.coupon.findUnique({ where: { id }, include: WITH_CATEGORY });
  if (!c) throw NOT_FOUND();
  return adminCoupon(c, (await usesOf(db, [id])).get(id) ?? NONE, new Date());
}

export async function createCoupon(db: PrismaClient, input: CouponInput): Promise<AdminCoupon> {
  const data = await couponData(db, input);
  const created = await db.coupon.create({ data, select: { id: true } }).catch(codeTaken);
  return current(db, created.id);
}

/**
 * Changes a code. A code orders have used keeps its name: their pages show it, as the customer typed it. Checked under
 * the code's lock (orders take it), so an order placed meanwhile counts.
 */
export async function updateCoupon(db: PrismaClient, id: string, input: CouponInput): Promise<AdminCoupon> {
  const data = await couponData(db, input);
  await db
    .$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ code: string }[]>`SELECT code FROM "Coupon" WHERE id = ${id}::uuid FOR UPDATE`;
      if (!row) throw NOT_FOUND();
      if (row.code !== data.code && (await tx.order.count({ where: { couponId: id } }))) {
        const message = 'Orders show this code by its name: keep it, or create a new code';
        throw new ApiProblem(409, 'COUPON_USED', message, [{ path: 'body.code', message }]);
      }
      await tx.coupon.update({ where: { id }, data });
    })
    .catch(codeTaken);
  return current(db, id);
}

/**
 * Removes a code no order has used; one that has is switched off instead, so its orders keep it. Under the code's
 * lock: an order being placed with it finishes first, and is counted.
 */
export async function deleteCoupon(db: PrismaClient, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Coupon" WHERE id = ${id}::uuid FOR UPDATE`;
    if (!row) throw NOT_FOUND();
    if (await tx.order.count({ where: { couponId: id } })) {
      throw new ApiProblem(409, 'COUPON_USED', 'Orders have used this code: switch it off instead.');
    }
    await tx.coupon.delete({ where: { id } });
  });
}

/**
 * A code applied to an order: what it gives and takes off, or why it doesn't apply. `lines`: the books that can be
 * ordered, each with its categories' paths (a code limited to a category covers books in it or below it). The uses per
 * customer are checked apart (`usedByNumber`). Within an order's transaction, lock the code first (`lockCoupon`), so
 * its uses are counted once.
 */
export async function applyCoupon(
  db: Db,
  code: string,
  { lines, deliveryPaisa }: { lines: { linePaisa: number; categoryPaths: string[] }[]; deliveryPaisa: number | null },
): Promise<QuoteCode & { couponId: string | null }> {
  const c = await db.coupon.findUnique({ where: { code }, include: WITH_CATEGORY });
  if (!c) return { code, kind: null, offer: '', discountPaisa: 0, problem: UNKNOWN_CODE, couponId: null };
  const scope = c.category?.path;
  const covered = (paths: string[]) => !scope || paths.some((p) => p === scope || p.startsWith(`${scope}/`));
  const subtotalPaisa = lines.reduce((n, l) => n + l.linePaisa, 0);
  const eligiblePaisa = lines.reduce((n, l) => n + (covered(l.categoryPaths) ? l.linePaisa : 0), 0);
  const used = await db.order.count({ where: { couponId: c.id, status: { not: 'CANCELLED' } } });
  const rules = rulesOf(c);
  const problem = couponProblem(
    rules,
    { used, usedByCustomer: null, subtotalPaisa, eligiblePaisa, deliveryPaisa },
    new Date(),
  );
  return {
    code,
    // A switched-off code reads like one the shop doesn't have.
    kind: c.isActive ? c.kind : null,
    offer: c.isActive ? couponOffer(rules) : '',
    discountPaisa: problem ? 0 : couponDiscount(c, { eligiblePaisa, deliveryPaisa }),
    problem,
    couponId: problem ? null : c.id,
  };
}

/**
 * The code's uses for this phone number are used up: the message, else null. Asked when an order is placed, once
 * nothing else stops it (a request made to fail on purpose mustn't tell anyone whether a number used a code).
 */
export async function usedByNumber(db: Db, couponId: string, phone: string): Promise<string | null> {
  const c = await db.coupon.findUnique({ where: { id: couponId }, select: { perCustomerLimit: true } });
  if (c?.perCustomerLimit == null) return null;
  const used = await db.order.count({ where: { couponId, phone, status: { not: 'CANCELLED' } } });
  return used >= c.perCustomerLimit ? USED_BY_NUMBER : null;
}

/** Holds a code until the order's transaction ends: two orders can't both take its last use. */
export async function lockCoupon(tx: Prisma.TransactionClient, code: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Coupon" WHERE code = ${code} FOR UPDATE`;
}
