// Discount codes (design: admin/promotions.html; the cart's and checkout's "Have a discount code?"). One code per
// order. Its uses are the orders placed with it that weren't cancelled; a customer is a phone number.
import { z } from 'zod';
import { formatPKR } from './money';

export const COUPON_KINDS = ['PERCENT', 'FIXED', 'FREE_DELIVERY'] as const;
export type CouponKind = (typeof COUPON_KINDS)[number];

/** A code as stored and compared: upper case, without spaces (shoppers type `eid 2026`). */
export const normalizeCode = (input: string) => input.trim().toUpperCase().replace(/\s+/g, '');
/** 3 to 30 letters, digits and hyphens, starting with a letter or digit (the database checks the same). */
export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,29}$/;
export const couponCodeSchema = z
  .string()
  .max(60)
  .transform(normalizeCode)
  .pipe(z.string().regex(CODE_PATTERN, 'Use 3 to 30 letters, digits or hyphens'));

/** What a code gives and when it works: the coupon, with its category's name when it is limited to one. */
export interface CouponRules {
  kind: CouponKind;
  percentOff: number | null;
  amountOffPaisa: number | null;
  minOrderPaisa: number;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  isActive: boolean;
  categoryName: string | null;
}

/**
 * The discount on an order. `eligiblePaisa`: the books the code covers (its category's, or all); `deliveryPaisa`: the
 * fee, or null until the city is known. A percentage is rounded to whole rupees; nothing is ever more than it covers.
 */
export function couponDiscount(
  c: Pick<CouponRules, 'kind' | 'percentOff' | 'amountOffPaisa'>,
  { eligiblePaisa, deliveryPaisa }: { eligiblePaisa: number; deliveryPaisa: number | null },
): number {
  switch (c.kind) {
    case 'PERCENT':
      return Math.min(eligiblePaisa, Math.round((eligiblePaisa * c.percentOff!) / 10_000) * 100);
    case 'FIXED':
      return Math.min(c.amountOffPaisa!, eligiblePaisa);
    case 'FREE_DELIVERY':
      return deliveryPaisa ?? 0;
  }
}

export type CouponStatus = 'active' | 'scheduled' | 'ended' | 'disabled' | 'used-up';

/** Whether a code works now, and if not why: switched off, ended, used up, or not started yet. */
export function couponStatus(
  c: Pick<CouponRules, 'isActive' | 'startsAt' | 'endsAt' | 'usageLimit'>,
  used: number,
  now: Date,
): CouponStatus {
  if (!c.isActive) return 'disabled';
  if (c.endsAt && c.endsAt <= now) return 'ended';
  if (c.usageLimit != null && used >= c.usageLimit) return 'used-up';
  if (c.startsAt && c.startsAt > now) return 'scheduled';
  return 'active';
}

const DAY = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
/** `25 Dec 2026`, Pakistan's day. */
export const couponDay = (at: Date) => DAY.format(at);

/** The message for a code the shop doesn't have, or has switched off: the same, so codes can't be told apart. */
export const UNKNOWN_CODE = 'That code isn’t valid. Check it and try again.';
/** The code's uses for one phone number are used up. */
export const USED_BY_NUMBER = 'This phone number has already used that code as many times as it can.';
/** Too many codes the shop doesn't have, tried from one address. */
export const TOO_MANY_CODES = 'Too many codes tried from here. Try again in an hour, or message us on WhatsApp.';

/**
 * Why a code doesn't apply to an order, in the shopper's words, or null when it does. `used`: its uses in all;
 * `usedByCustomer`: this phone number's, or null until the number is known (checked again when the order is placed).
 */
export function couponProblem(
  c: CouponRules,
  o: {
    used: number;
    usedByCustomer: number | null;
    subtotalPaisa: number;
    eligiblePaisa: number;
    deliveryPaisa: number | null;
  },
  now: Date,
): string | null {
  switch (couponStatus(c, o.used, now)) {
    case 'disabled':
      return UNKNOWN_CODE;
    case 'ended':
      return 'That code has ended.';
    case 'used-up':
      return 'That code has been used as many times as it can be.';
    case 'scheduled':
      return `That code starts on ${couponDay(c.startsAt!)}.`;
  }
  if (c.perCustomerLimit != null && o.usedByCustomer != null && o.usedByCustomer >= c.perCustomerLimit) {
    return USED_BY_NUMBER;
  }
  if (o.subtotalPaisa < c.minOrderPaisa) {
    return `That code is for orders of ${formatPKR(c.minOrderPaisa)} or more: add ${formatPKR(c.minOrderPaisa - o.subtotalPaisa)} more.`;
  }
  if (c.categoryName && o.eligiblePaisa === 0) {
    return `That code is for ${c.categoryName} books, and none are in your cart.`;
  }
  if (c.kind === 'FREE_DELIVERY' && o.deliveryPaisa === 0) return 'Delivery is already free on this order.';
  return null;
}

/** What a code gives, in a few words: `10% off`, `Rs 500 off Urdu books`, `Free delivery with Urdu books`. */
export function couponOffer(c: Pick<CouponRules, 'kind' | 'percentOff' | 'amountOffPaisa' | 'categoryName'>): string {
  if (c.kind === 'FREE_DELIVERY')
    return c.categoryName ? `Free delivery with ${c.categoryName} books` : 'Free delivery';
  const off = c.kind === 'PERCENT' ? `${c.percentOff}% off` : `${formatPKR(c.amountOffPaisa!)} off`;
  return c.categoryName ? `${off} ${c.categoryName} books` : off;
}

/** A real day, `2027-01-31` (Pakistan's): the code works from the start of its first day to the end of its last. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a day')
  .refine((v) => {
    // `2027-13-01` is no date at all (toISOString would throw), `2027-02-30` rolls over to March.
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, 'Choose a real day');

/** POST /api/v1/admin/coupons and PATCH /api/v1/admin/coupons/:id: a code as staff set it up. */
export const couponInputSchema = z
  .object({
    code: couponCodeSchema,
    kind: z.enum(COUPON_KINDS),
    percentOff: z.number().int().min(1).max(100).nullable(),
    amountOffPaisa: z.number().int().min(100).max(100_000_000).nullable(),
    minOrderPaisa: z.number().int().min(0).max(100_000_000),
    categoryId: z.uuid().nullable(),
    startsOn: day.nullable(),
    endsOn: day.nullable(),
    usageLimit: z.number().int().min(1).max(10_000_000).nullable(),
    perCustomerLimit: z.number().int().min(1).max(1000).nullable(),
    isActive: z.boolean(),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (c.kind === 'PERCENT' && c.percentOff == null) {
      ctx.addIssue({ code: 'custom', path: ['percentOff'], message: 'Enter the percentage off, 1 to 100' });
    }
    if (c.kind === 'FIXED' && c.amountOffPaisa == null) {
      ctx.addIssue({ code: 'custom', path: ['amountOffPaisa'], message: 'Enter the amount off' });
    }
    if (c.startsOn && c.endsOn && c.endsOn < c.startsOn) {
      ctx.addIssue({ code: 'custom', path: ['endsOn'], message: 'End on or after the start' });
    }
  })
  // Only the value its kind uses is kept (the database refuses the others).
  .transform((c) => ({
    ...c,
    percentOff: c.kind === 'PERCENT' ? c.percentOff : null,
    amountOffPaisa: c.kind === 'FIXED' ? c.amountOffPaisa : null,
  }));
export type CouponInput = z.infer<typeof couponInputSchema>;

/** A code in the admin's list. Days are Pakistan's: it works from the start of `startsOn` to the end of `endsOn`. */
export interface AdminCoupon {
  id: string;
  code: string;
  kind: CouponKind;
  percentOff: number | null;
  amountOffPaisa: number | null;
  minOrderPaisa: number;
  category: { id: string; name: string } | null;
  startsOn: string | null;
  endsOn: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  isActive: boolean;
  /** Orders placed with it that weren't cancelled. */
  used: number;
  /** Any order was placed with it, cancelled ones too: it can't be removed or renamed then. */
  hasOrders: boolean;
  status: CouponStatus;
  offer: string;
}

export interface AdminCouponList {
  items: AdminCoupon[];
}
