// Staff's side of orders: the order's states and actions, request schemas, and the admin API's answers. Server side
// and admin pages only (it imports zod).
import { z } from 'zod';
import type { CustomerNoteView } from './admin-customers';
import { cityKey, orderLabel, type PaymentMethod, type PaymentStatus } from './checkout';
import { formatPKR } from './money';

export const ORDER_STATUSES = ['PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED', 'COMPLETED'] as const;
export const FULFILMENT_STATUSES = [
  'UNFULFILLED',
  'PARTIALLY_SHIPPED',
  'SHIPPED',
  'DELIVERED',
  'RETURNED_TO_ORIGIN',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number];
export type OrderAction =
  'confirm' | 'verify-payment' | 'reject-payment' | 'cancel' | 'ship' | 'deliver' | 'return' | 'mark-refunded';
export type { PaymentMethod, PaymentStatus } from './checkout';

/**
 * What staff can do to an order now. Cash on delivery: confirm it with the customer. Bank transfer: once the customer
 * has sent a receipt, mark the payment received (which confirms the order) or reject the receipt. Then ship it, and
 * mark it delivered, or returned when the courier brings the parcel back; cancel any time before it ships.
 */
export function allowedActions(order: {
  status: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
}): OrderAction[] {
  // A paid order that was cancelled: the money goes back to the customer.
  if (order.status === 'CANCELLED') return order.paymentStatus === 'PAID' ? ['mark-refunded'] : [];
  if (order.status === 'PENDING_CONFIRMATION') {
    if ((order.paymentMethod ?? 'COD') === 'COD') return ['confirm', 'cancel'];
    // A receipt waiting is settled first (received or rejected): the money may have arrived.
    return order.paymentStatus === 'AWAITING_VERIFICATION' ? ['verify-payment', 'reject-payment'] : ['cancel'];
  }
  if (order.status !== 'CONFIRMED') return [];
  if (order.fulfilmentStatus === 'UNFULFILLED') return ['ship', 'cancel'];
  if (order.fulfilmentStatus === 'SHIPPED') return ['deliver', 'return'];
  return [];
}

/** A WhatsApp chat with the customer, with the confirmation message ready for staff to send. */
export function whatsappConfirmHref(order: {
  phone: string;
  customerName: string;
  number: number;
  totalPaisa: number;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
}): string {
  // Only what is true: "paid" once the payment is in, never before.
  const payment =
    (order.paymentMethod ?? 'COD') === 'COD'
      ? 'cash on delivery'
      : order.paymentStatus === 'PAID'
        ? 'paid'
        : 'payment not received yet';
  const text =
    `Assalam o alaikum ${order.customerName}, this is Readers Planet about your order ${orderLabel(order.number)} ` +
    `(${payment}, ${formatPKR(order.totalPaisa)}). Can you confirm the order and your address, so we can send it?`;
  return `https://wa.me/${order.phone.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;
}

/** The order lists staff work from. */
export const ORDER_VIEWS = ['to-confirm', 'to-verify', 'awaiting-payment', 'to-ship', 'shipped', 'all'] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

/** GET /api/v1/admin/orders */
/** A day, `2026-12-01` (read as Pakistan's day). */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Like 2026-12-01')
  // Date.parse rolls an impossible day over (31 Feb is 3 Mar): the day must come back as written.
  .refine((d) => {
    const t = Date.parse(`${d}T00:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
  }, 'Not a date');

export const adminOrdersQuerySchema = z.object({
  view: z.enum(ORDER_VIEWS).default('to-confirm'),
  /** An order number (`RP-10532` or `10532`), a phone number, or a name. */
  q: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  /** Filters (design: orders.html): how it's paid, the city (any case), the days placed (Pakistan's days). */
  payment: z.enum(['COD', 'BANK_TRANSFER']).optional(),
  city: z.string().trim().min(1).max(60).optional(),
  from: day.optional(),
  to: day.optional(),
  /** Each list's own order unless set. */
  sort: z.enum(['oldest', 'newest']).optional(),
});
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);

export const confirmSchema = z.object({ note: optionalText(500) }).strict();

/**
 * A confirmation call that didn't settle the order (design: cod-queue.html). Confirmed and Customer cancelled are the
 * confirm and cancel steps themselves.
 */
export const CALL_OUTCOMES = ['no-answer', 'call-back', 'wrong-number'] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];
export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  'no-answer': 'No answer',
  'call-back': 'Call back later',
  'wrong-number': 'Wrong number',
};
/** POST /api/v1/admin/orders/:id/call */
export const callSchema = z.object({ outcome: z.enum(CALL_OUTCOMES), note: optionalText(300) }).strict();
export type CallInput = z.infer<typeof callSchema>;
export const cancelSchema = z
  .object({ reason: z.string().trim().min(1, 'Say why the order is cancelled').max(300) })
  .strict();
/**
 * POST /api/v1/admin/orders/:id/return: the courier brought the parcel back (refused at the door, not home, wrong
 * address). It counts towards the number's refusals: see `mustPayFirst`.
 */
export const returnSchema = z
  .object({ reason: z.string().trim().min(1, 'Say what happened to the parcel').max(300) })
  .strict();
export const shipSchema = z
  .object({
    courier: z.string().trim().min(1, 'Enter the courier').max(60),
    trackingNo: optionalText(60),
  })
  .strict();
/** POST /api/v1/admin/orders/bulk-ship: confirmed orders handed to one courier at once (no tracking numbers). */
export const bulkShipSchema = z
  .object({ ids: z.array(z.uuid()).min(1, 'Choose the orders').max(100), courier: shipSchema.shape.courier })
  .strict();
/** GET /api/v1/admin/orders/many?ids=a,b: several orders in full (packing slips), at most 100. */
export const manyOrdersQuerySchema = z.object({
  ids: z
    .string()
    .transform((v) => v.split(',').filter(Boolean))
    .pipe(z.array(z.uuid()).min(1).max(100)),
});

/** The receipt staff opened: a newer one sent meanwhile makes the step "changed". */
export const verifyPaymentSchema = z.object({ paymentId: z.uuid() }).strict();
export const rejectPaymentSchema = z
  .object({ paymentId: z.uuid(), reason: z.string().trim().min(1, 'Say why, so the customer can fix it').max(300) })
  .strict();
export const noteSchema = z.object({ message: z.string().trim().min(1, 'Write the note').max(1000) }).strict();

/** POST and PATCH /api/v1/admin/shipping-zones. A zone with no cities is the catch-all for every other city. */
export const zoneInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the zone').max(60),
    cities: z
      .array(z.string().trim().max(60))
      .max(300)
      .transform((cities) => cities.filter(Boolean)),
    firstKgPaisa: z.number().int().min(0).max(10_000_000),
    extraKgPaisa: z.number().int().min(0).max(10_000_000),
    freeOverPaisa: z.number().int().min(0).max(100_000_000).nullable(),
    codAllowed: z.boolean(),
    etaMinDays: z.number().int().min(0).max(60),
    etaMaxDays: z.number().int().min(0).max(60),
    sortOrder: z.number().int().min(0).max(1000).default(0),
  })
  .strict()
  .superRefine((zone, ctx) => {
    const keys = zone.cities.map(cityKey);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: 'custom', path: ['cities'], message: 'Each city is listed once' });
    }
    if (zone.etaMaxDays < zone.etaMinDays) {
      ctx.addIssue({
        code: 'custom',
        path: ['etaMaxDays'],
        message: 'The longest delivery time can’t be shorter than the shortest',
      });
    }
  });
export type ZoneInput = z.infer<typeof zoneInputSchema>;

// Answers of the admin orders API.

export interface AdminOrderSummary {
  id: string;
  number: number;
  placedAt: string;
  customerName: string;
  /** E.164, as stored. */
  phone: string;
  city: string;
  totalPaisa: number;
  itemCount: number;
  /** The customer asked for gift wrap: the packer wraps it. */
  giftWrap: boolean;
  status: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** In the lists: the confirmation calls made (how many, the last one's outcome and time) and the customer's other
   * orders by the same number. */
  queue?: {
    calls: number;
    lastCall: { outcome: CallOutcome; at: string } | null;
    /** `prepay`: the number must pay first (2 refused parcels, or staff's choice: `prepayRequired`). */
    history: { orders: number; delivered: number; refused: number; prepay: boolean };
  };
}

export interface AdminOrderList {
  items: AdminOrderSummary[];
  total: number;
  page: number;
  pageCount: number;
  /** Orders waiting in each working list (for the tabs and the admin's home). */
  counts: { toConfirm: number; toVerify: number; awaitingPayment: number; toShip: number; shipped: number };
}

/** GET /api/v1/admin/dashboard: how the shop is doing, for the admin's home. Cancelled orders never count. */
export interface AdminDashboard {
  /** Orders placed today (Pakistan time), and what they come to: not cancelled, but not all confirmed or paid yet. */
  today: { orders: number; salesPaisa: number };
  /** The average order over the last 30 days; null with none. */
  averageOrderPaisa: number | null;
  /** Of the orders sent in the last 30 days, the share the courier brought back (percent, one decimal); null with none. */
  returnedPercent: number | null;
  /** Orders placed on each of the last 14 days, oldest first, by how they pay: cash on delivery, or ahead (bank
   * transfer, later the wallets), whether or not the money has arrived yet. */
  daily: { date: string; cod: number; online: number }[];
  /** Stocked editions down to 3 copies or fewer, the best sellers first. */
  lowStock: { editionId: string; workId: string; title: string; label: string; stockQty: number; sold7: number }[];
  /** The newest orders. */
  latest: AdminOrderSummary[];
  /** Of the COD orders of the last 30 days staff have decided, the share confirmed (percent, one decimal); null with
   * none. */
  codConfirmedPercent: number | null;
  /** Print jobs being printed now. */
  printing: number;
  /** Orders not yet sent that are waiting for a book to be ordered in. */
  awaitingStock: number;
  /** Customer accounts opened today (Pakistan time). */
  newCustomers: number;
}

export interface AdminOrder extends AdminOrderSummary {
  /**
   * The customer's other orders by the same number: how many, delivered, refused at the door, cancelled; and whether
   * the number must pay first (2 refused parcels, or staff's choice: `prepayRequired`).
   */
  history: { orders: number; delivered: number; refused: number; cancelled: number; prepay: boolean };
  email: string | null;
  address: { city: string; area: string; line1: string; landmark: string | null };
  customerNote: string | null;
  /** Staff's notes on the customer's number (customers.html), for whoever calls them. */
  staffNote: CustomerNoteView | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotalPaisa: number;
  shippingPaisa: number;
  /** Gift wrap's fee as charged (0 without gift wrap, or when it was free: see `giftWrap`). */
  giftWrapPaisa: number;
  discountPaisa: number;
  /** The discount code used, if any. */
  discountCode: string | null;
  /** Bank transfer: the time to pay by, after which the worker cancels the order. */
  payBy: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  items: {
    id: string;
    editionId: string;
    title: string;
    formatLabel: string;
    isbn13: string | null;
    quantity: number;
    unitPricePaisa: number;
    lineTotalPaisa: number;
    /** Copies taken from the shelf when ordered; the rest are to be ordered in. */
    stockTaken: number;
  }[];
  shipments: { id: string; courier: string; trackingNo: string | null; status: string; bookedAt: string }[];
  /** Payments and receipts, oldest first. A receipt opens through GET /admin/payments/:id/receipt. */
  payments: {
    id: string;
    method: PaymentMethod;
    status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
    amountPaisa: number;
    createdAt: string;
    hasReceipt: boolean;
  }[];
  /** Newest first. */
  events: { id: string; type: string; message: string | null; by: string | null; at: string }[];
  actions: OrderAction[];
}

export interface AdminZone extends Omit<ZoneInput, 'sortOrder'> {
  id: string;
  sortOrder: number;
}
