// Staff's side of orders: the order's states and actions, request schemas, and the admin API's answers. Server side
// and admin pages only (it imports zod).
import { z } from 'zod';
import { cityKey, orderLabel } from './checkout';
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
export type OrderAction = 'confirm' | 'cancel' | 'ship' | 'deliver';

/**
 * What staff can do to an order now: confirm it with the customer, ship it, mark it delivered (cash collected); and
 * cancel it any time before it ships.
 */
export function allowedActions(order: { status: OrderStatus; fulfilmentStatus: FulfilmentStatus }): OrderAction[] {
  if (order.status === 'PENDING_CONFIRMATION') return ['confirm', 'cancel'];
  if (order.status !== 'CONFIRMED') return [];
  if (order.fulfilmentStatus === 'UNFULFILLED') return ['ship', 'cancel'];
  if (order.fulfilmentStatus === 'SHIPPED') return ['deliver'];
  return [];
}

/** A WhatsApp chat with the customer, with the confirmation message ready for staff to send. */
export function whatsappConfirmHref(order: {
  phone: string;
  customerName: string;
  number: number;
  totalPaisa: number;
  paymentMethod?: 'COD' | 'JAZZCASH' | 'EASYPAISA' | 'BANK_TRANSFER';
  paymentStatus?: AdminOrder['paymentStatus'];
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
export const ORDER_VIEWS = ['to-confirm', 'to-ship', 'shipped', 'all'] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

/** GET /api/v1/admin/orders */
export const adminOrdersQuerySchema = z.object({
  view: z.enum(ORDER_VIEWS).default('to-confirm'),
  /** An order number (`RP-10532` or `10532`), a phone number, or a name. */
  q: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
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
export const cancelSchema = z
  .object({ reason: z.string().trim().min(1, 'Say why the order is cancelled').max(300) })
  .strict();
export const shipSchema = z
  .object({
    courier: z.string().trim().min(1, 'Enter the courier').max(60),
    trackingNo: optionalText(60),
  })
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
  status: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
}

export interface AdminOrderList {
  items: AdminOrderSummary[];
  total: number;
  page: number;
  pageCount: number;
  /** Orders waiting in each working list (for the tabs and the admin's home). */
  counts: { toConfirm: number; toShip: number; shipped: number };
}

export interface AdminOrder extends AdminOrderSummary {
  email: string | null;
  address: { city: string; area: string; line1: string; landmark: string | null };
  customerNote: string | null;
  paymentMethod: 'COD' | 'JAZZCASH' | 'EASYPAISA' | 'BANK_TRANSFER';
  paymentStatus: 'UNPAID' | 'AWAITING_VERIFICATION' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
  subtotalPaisa: number;
  shippingPaisa: number;
  discountPaisa: number;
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
  /** Newest first. */
  events: { id: string; type: string; message: string | null; by: string | null; at: string }[];
  actions: OrderAction[];
}

export interface AdminZone extends Omit<ZoneInput, 'sortOrder'> {
  id: string;
  sortOrder: number;
}
