// The cart and checkout: request schemas, delivery zones and fees, and the API's answers. Shared by the API (which
// prices everything again) and the store's cart and checkout pages. Imports zod: server and checkout pages only.
import { z } from 'zod';
import type { Availability, BookFormat } from './catalog';
import { MAX_CART_LINES, MAX_QUANTITY } from './cart';
import type { PublicBankAccount } from './payments';
import { normalizeCode, type CouponKind } from './coupons';
import { normalizePakistaniMobile } from './phone';

export { MAX_CART_LINES, MAX_QUANTITY };
/** Weight used for an edition with none recorded, so delivery can still be priced. */
export const DEFAULT_BOOK_WEIGHT_GRAMS = 500;

const cartItems = z
  .array(z.object({ editionId: z.uuid(), quantity: z.number().int().min(1).max(MAX_QUANTITY) }).strict())
  .min(1)
  .max(MAX_CART_LINES)
  .refine((items) => new Set(items.map((i) => i.editionId)).size === items.length, {
    message: 'Each edition is listed once',
  });

/** A discount code as typed: checked by the API, which says why it doesn't apply rather than refusing the request. */
const codeField = z
  .string()
  .max(60)
  .nullable()
  .optional()
  .transform((v) => (v && normalizeCode(v)) || null);

/** POST /api/v1/checkout/quote: the cart priced now, with delivery when the city is known, and a discount code. */
export const quoteRequestSchema = z
  .object({
    items: cartItems,
    city: z.string().trim().max(60).optional(),
    code: codeField,
    /** Gift wrap ticked: its fee goes in the total, when the shop offers it. */
    giftWrap: z.boolean().default(false),
  })
  .strict();

const required = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);

/** POST /api/v1/orders. `checkoutId` is made once per checkout page, so a repeated submit places one order. */
export const orderRequestSchema = z
  .object({
    checkoutId: z.uuid(),
    items: cartItems,
    customerName: required(100, 'Enter your name'),
    phone: z.string().transform((v, ctx) => {
      const phone = normalizePakistaniMobile(v);
      if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, like 0300 1234567' });
      return phone ?? '';
    }),
    email: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .optional()
      .transform((v) => v || null)
      .pipe(z.email({ message: 'Enter an email address, like name@example.com, or leave it empty' }).nullable()),
    city: required(60, 'Choose your city'),
    area: required(100, 'Enter your area'),
    line1: required(200, 'Enter the house, street and block'),
    landmark: optional(200),
    note: optional(500),
    // JazzCash and Easypaisa arrive with their merchant accounts.
    paymentMethod: z.enum(['COD', 'BANK_TRANSFER']),
    /** A discount code: the order is refused, saying why, if it doesn't apply now. */
    code: codeField,
    /** Gift wrap: the order is refused, saying so, if the shop doesn't offer it now. */
    giftWrap: z.boolean().default(false),
    /** The total the customer was shown: the order is refused if it differs now (a price or fee changed). */
    expectedTotalPaisa: z.number().int().min(0).optional(),
  })
  .strict();

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;
export type OrderRequest = z.infer<typeof orderRequestSchema>;

/** A delivery zone (ShippingZone). A zone with no cities is the catch-all for every other city. */
export interface Zone {
  id: string;
  name: string;
  cities: string[];
  firstKgPaisa: number;
  extraKgPaisa: number;
  freeOverPaisa: number | null;
  codAllowed: boolean;
  etaMinDays: number;
  etaMaxDays: number;
}

/** Cities compare without case or extra spaces. */
export const cityKey = (city: string) => city.trim().replace(/\s+/g, ' ').toLowerCase();

/** The zone a city is in, else the catch-all zone, else null (no delivery there, or no city yet). */
export function zoneFor<T extends Pick<Zone, 'cities'>>(zones: T[], city: string): T | null {
  const key = cityKey(city);
  if (!key) return null;
  return (
    zones.find((z) => z.cities.some((c) => cityKey(c) === key)) ?? zones.find((z) => z.cities.length === 0) ?? null
  );
}

/** The fee: the first kilo, then each started kilo after it; free from the zone's threshold (if it has one) up. */
export function deliveryFee(
  zone: Pick<Zone, 'firstKgPaisa' | 'extraKgPaisa' | 'freeOverPaisa'>,
  weightGrams: number,
  subtotalPaisa: number,
): number {
  if (zone.freeOverPaisa != null && subtotalPaisa >= zone.freeOverPaisa) return 0;
  const kilos = Math.max(1, Math.ceil(weightGrams / 1000));
  return zone.firstKgPaisa + (kilos - 1) * zone.extraKgPaisa;
}

// The API's answers.

export interface QuoteLine {
  editionId: string;
  /** The book's web address (`/books/<slug>`). */
  slug: string;
  title: string;
  titleUr: string | null;
  authors: string[];
  format: BookFormat;
  languageCode: string;
  coverPath: string | null;
  unitPricePaisa: number;
  /** The price before a sale, when on sale. */
  wasPaisa: number | null;
  quantity: number;
  availability: Availability;
  /** The most that can be ordered now (copies left, for a book kept in stock), or null for no limit. */
  maxQuantity: number | null;
  /** Why this line can't be ordered as it is (left out of the totals), or null. */
  problem: string | null;
  /** The same, for code to act on: none left, or more than are left. */
  problemCode: 'OUT_OF_STOCK' | 'TOO_MANY' | null;
}

/** GET /api/v1/delivery-zones: the delivery rates staff set, for the delivery page. */
export interface DeliveryZones {
  zones: {
    name: string;
    /** Empty: everywhere no other zone lists. */
    cities: string[];
    firstKgPaisa: number;
    extraKgPaisa: number;
    freeOverPaisa: number | null;
    codAllowed: boolean;
    etaMinDays: number;
    etaMaxDays: number;
  }[];
}

export interface QuoteDelivery {
  city: string;
  feePaisa: number;
  /** Free delivery from this subtotal, or null. */
  freeOverPaisa: number | null;
  codAllowed: boolean;
  etaMinDays: number;
  etaMaxDays: number;
}

export interface CheckoutQuote {
  lines: QuoteLine[];
  /** Editions in the cart the shop doesn't sell (removed, hidden): only their ids, for the cart to drop them. */
  removed: string[];
  /** Lines that can be ordered. */
  subtotalPaisa: number;
  /** Null until a city is chosen (and for a city with no delivery: see `problems`). */
  delivery: QuoteDelivery | null;
  /**
   * The discount code asked for: what it gives and takes off (`discountPaisa`), or why it doesn't apply (`problem`,
   * and nothing taken off). Null when none was asked.
   */
  code: QuoteCode | null;
  /** Gift wrap, when the shop offers it: its fee, and whether it was asked for (then in the total). Null: not offered. */
  giftWrap: { feePaisa: number; chosen: boolean } | null;
  /** Subtotal, delivery and gift wrap, less the discount. */
  totalPaisa: number;
  /** Why the order can't be placed as it is: a line, or delivery. Empty when it can. */
  problems: string[];
  /** Cities for the checkout's city list, from the delivery zones. */
  cities: string[];
  /** Free delivery from this subtotal in the city's zone, or the lowest threshold before a city is chosen. */
  freeOverPaisa: number | null;
}

export interface QuoteCode {
  code: string;
  /** Null for a code the shop doesn't have. */
  kind: CouponKind | null;
  /** `10% off`, `Free delivery`: empty for a code the shop doesn't have. */
  offer: string;
  discountPaisa: number;
  problem: string | null;
}

/** POST /api/v1/orders: where to send the customer (the order page needs the token). */
export interface PlacedOrder {
  number: number;
  token: string;
}

/** GET /api/v1/orders/:number?token=: the order, as its customer sees it. */
export type PaymentMethod = 'COD' | 'JAZZCASH' | 'EASYPAISA' | 'BANK_TRANSFER';
export type PaymentStatus = 'UNPAID' | 'AWAITING_VERIFICATION' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export interface CustomerOrder {
  number: number;
  status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  placedAt: string;
  customerName: string;
  /** In a customer's account already (so the page doesn't offer to save it into one). */
  inAccount: boolean;
  /** Shown masked (`0300 •••• 567`). */
  phone: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Bank transfer: when the latest receipt was sent, and why the last one was rejected (if it was, since). */
  payment: { receiptSentAt: string | null; lastRejection: string | null };
  /** Where to pay: the shop's accounts, for a bank-transfer order not paid yet (empty otherwise). */
  bankAccounts: PublicBankAccount[];
  address: { city: string; area: string; line1: string; landmark: string | null };
  items: {
    title: string;
    formatLabel: string;
    quantity: number;
    unitPricePaisa: number;
    lineTotalPaisa: number;
    cover: OrderCover;
  }[];
  subtotalPaisa: number;
  shippingPaisa: number;
  /** Gift wrap was asked for, and its fee as charged (0 when free). */
  giftWrap: boolean;
  giftWrapPaisa: number;
  discountPaisa: number;
  /** The discount code used, if any. */
  discountCode: string | null;
  totalPaisa: number;
  progress: OrderProgress;
}

/** What the cover of an ordered book is drawn from, as it is in the store today. */
export interface OrderCover {
  slug: string;
  title: string;
  titleUr: string | null;
  coverPath: string | null;
}

/** Where an order has got to, for its customer: each step's time (ISO 8601), or null until it happens. */
export interface OrderProgress {
  placedAt: string;
  /** Bank transfer not paid yet: the time to pay by, after which the order is cancelled. Null otherwise. */
  payBy: string | null;
  /** Cancelled because the bank transfer didn't arrive in time. */
  notPaidInTime: boolean;
  confirmedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  /** The courier brought the parcel back (the order is cancelled then, at `cancelledAt`). */
  returned: boolean;
  courier: string | null;
  trackingNo: string | null;
}

/**
 * Parcels to one phone number that may come back (refused at the door, not home, a wrong address) before the number
 * must pay first: no more cash on delivery (design: admin/customers.html, "Prepay only").
 */
export const PREPAY_AFTER_REFUSALS = 2;
/** Whether a phone number with this many parcels returned must pay before we send the next. */
export const mustPayFirst = (refused: number) => refused >= PREPAY_AFTER_REFUSALS;

/**
 * Staff's choice about a number paying on delivery (the PrepayRule table): put on prepay, or lifted. A lift covers the
 * refusals seen when it was made (`refusedWhenSet`): another parcel coming back puts the number on prepay again.
 */
export interface StaffPrepayChoice {
  prepayOnly: boolean;
  refusedWhenSet: number;
}
/** Whether staff's choice still holds for a number with this many refused parcels. */
export const staffChoiceHolds = (refused: number, choice: StaffPrepayChoice | null): choice is StaffPrepayChoice =>
  !!choice && (choice.prepayOnly || refused <= choice.refusedWhenSet);
/** Whether a number must pay first: staff's choice while it holds, else the automatic rule (`mustPayFirst`). */
export const prepayRequired = (refused: number, choice: StaffPrepayChoice | null) =>
  staffChoiceHolds(refused, choice) ? choice.prepayOnly : mustPayFirst(refused);

/** POST /api/v1/orders/track: an order number as customers write it (`RP-10532`, `10532`) and its phone. */
export const trackRequestSchema = z
  .object({
    number: z.string().transform((v, ctx) => {
      // Dashes of any kind (phone keyboards autocorrect to an en dash), spaces and # are ignored.
      const digits = /^(?:rp)?[\s#\-\u2010-\u2015]*(\d{1,10})$/i.exec(v.trim());
      const number = digits ? Number(digits[1]) : 0;
      // Order numbers are 32-bit integers in the database.
      if (!number || number > 2_147_483_647) {
        ctx.addIssue({ code: 'custom', message: 'Enter the order number, like RP-10532' });
      }
      return number;
    }),
    phone: z.string().transform((v, ctx) => {
      const phone = normalizePakistaniMobile(v);
      if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter the mobile number you ordered with' });
      return phone ?? '';
    }),
  })
  .strict();
export type TrackRequest = z.infer<typeof trackRequestSchema>;

/**
 * POST /api/v1/orders/track: an order found by its number and phone. Less than the order page shows (that link is a
 * secret; a number and phone could be guessed): first name, city and area, the books and the total.
 */
export interface TrackedOrder {
  number: number;
  status: CustomerOrder['status'];
  firstName: string;
  city: string;
  area: string;
  paymentMethod: CustomerOrder['paymentMethod'];
  paymentStatus: CustomerOrder['paymentStatus'];
  items: { title: string; formatLabel: string; quantity: number; cover: OrderCover }[];
  totalPaisa: number;
  progress: OrderProgress;
}

/** A customer's number as shown on screens that anyone holding the link could see: `0300 •••• 567`. */
export function maskedPhone(e164: string): string {
  const local = '0' + e164.slice(3);
  return `${local.slice(0, 4)} •••• ${local.slice(-3)}`;
}

/** The name we greet a customer by: the first word of the name they gave. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** `RP-10532`. */
export const orderLabel = (number: number) => `RP-${number}`;
