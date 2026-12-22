import { paisaToRupees, parseRupeesToPaisa } from '@rp/shared';
import {
  adminOrdersQuerySchema,
  CALL_OUTCOME_LABELS,
  type AdminOrder,
  type AdminOrderSummary,
  zoneInputSchema,
  type AdminOrdersQuery,
  type AdminZone,
  type FulfilmentStatus,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ZoneInput,
} from '@rp/shared/admin-orders';
import { mustPayFirst } from '@rp/shared/checkout';
import type { SearchParams } from './listing';
import type { StockTone } from './stock';

// The admin's orders screens: list addresses, how an order's state reads, and the delivery zone form.

const DEFAULTS = adminOrdersQuerySchema.parse({});

/** The list's query from the address bar; each malformed value falls back to its default. */
export function parseOrdersQuery(params: SearchParams): AdminOrdersQuery {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const field = <K extends keyof AdminOrdersQuery>(key: K): Partial<AdminOrdersQuery> => {
    const parsed = adminOrdersQuerySchema.shape[key].safeParse(one(params[key]));
    return parsed.success && parsed.data !== undefined ? { [key]: parsed.data } : {};
  };
  return {
    ...DEFAULTS,
    ...field('view'),
    ...field('q'),
    ...field('page'),
    ...field('payment'),
    ...field('city'),
    ...field('from'),
    ...field('to'),
    ...field('sort'),
  };
}

/** The filters, in a fixed order (so one list has one address). */
const FILTERS = ['payment', 'city', 'from', 'to', 'sort'] as const;
function setFilters(params: URLSearchParams, q: Partial<AdminOrdersQuery>) {
  for (const key of FILTERS) {
    const value = q[key];
    if (value) params.set(key, value);
  }
  return params;
}

export function ordersHref(q: Partial<AdminOrdersQuery>): string {
  const params = new URLSearchParams();
  if (q.view && q.view !== DEFAULTS.view) params.set('view', q.view);
  if (q.q) params.set('q', q.q);
  setFilters(params, q);
  if (q.page && q.page !== 1) params.set('page', String(q.page));
  const s = params.toString();
  return `/admin/orders${s ? `?${s}` : ''}`;
}

/** The list on screen as a CSV file, every page of it (same-site, with the session cookie). */
export const ordersExportHref = (q: AdminOrdersQuery) =>
  `/api/v1/admin/orders/export?${setFilters(new URLSearchParams({ view: q.view, ...(q.q ? { q: q.q } : {}) }), q)}`;

export const ordersApiPath = (q: AdminOrdersQuery) => {
  const params = new URLSearchParams({ view: q.view, page: String(q.page) });
  if (q.q) params.set('q', q.q);
  return `v1/admin/orders?${setFilters(params, q)}`;
};

/** Whether any filter is set (the Clear link). */
export const hasOrderFilters = (q: AdminOrdersQuery) => FILTERS.some((key) => q[key]);

/** Where an order is, in staff's words, with a tone (never the only signal: the words are always shown). */
export function orderStatus(o: {
  status: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
}): {
  label: string;
  tone: StockTone;
} {
  // The parcel came back (which closes the order). Paid first: whether to refund is the shop's call, so only "paid".
  if (o.fulfilmentStatus === 'RETURNED_TO_ORIGIN') {
    return o.paymentStatus === 'PAID' ? { label: 'Returned, paid', tone: 'warn' } : { label: 'Returned', tone: 'out' };
  }
  if (o.status === 'CANCELLED') {
    return o.paymentStatus === 'PAID'
      ? { label: 'Cancelled, refund owed', tone: 'warn' }
      : { label: 'Cancelled', tone: 'out' };
  }
  if (o.status === 'PENDING_CONFIRMATION' && o.paymentMethod === 'BANK_TRANSFER') {
    return o.paymentStatus === 'AWAITING_VERIFICATION'
      ? { label: 'To verify', tone: 'warn' }
      : { label: 'Awaiting payment', tone: 'out' };
  }
  if (o.status === 'PENDING_CONFIRMATION') return { label: 'To confirm', tone: 'warn' };
  if (o.status === 'COMPLETED' || o.fulfilmentStatus === 'DELIVERED') return { label: 'Delivered', tone: 'ok' };
  if (o.fulfilmentStatus === 'SHIPPED' || o.fulfilmentStatus === 'PARTIALLY_SHIPPED')
    return { label: 'Shipped', tone: 'pre' };
  return { label: 'To ship', tone: 'pre' };
}

/** Where a line's copies come from: the shelf (taken when ordered), or to be ordered in. */
export function shelfLabel(item: { quantity: number; stockTaken: number }): string {
  if (item.stockTaken >= item.quantity) return 'From the shelf';
  if (item.stockTaken === 0) return 'To order in';
  return `${item.stockTaken} from the shelf, ${item.quantity - item.stockTaken} to order in`;
}

const EVENTS: Record<string, string> = {
  placed: 'Order placed',
  confirmed: 'Confirmed with the customer',
  cancelled: 'Cancelled',
  shipped: 'Handed to the courier',
  delivered: 'Delivered',
  // Refused at the door, not home, a wrong address: the event's message says which.
  returned: 'Parcel came back',
  note: 'Note',
  receipt_sent: 'Receipt sent by the customer',
  payment_verified: 'Payment received',
  payment_rejected: 'Receipt rejected',
  refunded: 'Refunded',
  call: 'Called the customer',
  // By the worker: a bank transfer not received in time.
  expired: 'Cancelled: not paid in time',
};
export const eventLabel = (type: string) => EVENTS[type] ?? type;

// The shop is in Pakistan: staff read times there, whatever the server's own time zone.
const TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Karachi',
});
export const orderTime = (iso: string) => TIME.format(new Date(iso));

// The delivery zone form: fees in rupees, cities one per line.

export interface ZoneForm {
  name: string;
  cities: string;
  firstKg: string;
  extraKg: string;
  freeOver: string;
  codAllowed: boolean;
  etaMin: string;
  etaMax: string;
  sortOrder: string;
}

export function zoneToForm(zone: AdminZone | undefined): ZoneForm {
  return {
    name: zone?.name ?? '',
    cities: zone?.cities.join('\n') ?? '',
    firstKg: zone ? paisaToRupees(zone.firstKgPaisa) : '',
    extraKg: zone ? paisaToRupees(zone.extraKgPaisa) : '',
    freeOver: zone?.freeOverPaisa == null ? '' : paisaToRupees(zone.freeOverPaisa),
    codAllowed: zone?.codAllowed ?? true,
    etaMin: zone ? String(zone.etaMinDays) : '',
    etaMax: zone ? String(zone.etaMaxDays) : '',
    sortOrder: String(zone?.sortOrder ?? 0),
  };
}

/** The API's zone fields (paisa, days) as the form's fields (rupees, days). */
export const ZONE_FIELDS: Record<string, keyof ZoneForm> = {
  firstKgPaisa: 'firstKg',
  extraKgPaisa: 'extraKg',
  freeOverPaisa: 'freeOver',
  etaMinDays: 'etaMin',
  etaMaxDays: 'etaMax',
};

export function zoneFromForm(
  form: ZoneForm,
): { ok: true; data: ZoneInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const rupees = (key: 'firstKg' | 'extraKg' | 'freeOver', optional = false) => {
    const v = form[key].trim();
    if (!v && optional) return null;
    const paisa = parseRupeesToPaisa(v);
    if (paisa == null) errors[key] = 'Enter an amount in rupees, like 150';
    return paisa ?? 0;
  };
  const days = (key: 'etaMin' | 'etaMax' | 'sortOrder') => {
    const v = form[key].trim();
    if (!/^\d{1,4}$/.test(v))
      errors[key] = key === 'sortOrder' ? 'Enter a whole number' : 'Enter a whole number of days';
    return Number(v) || 0;
  };
  const parsed = zoneInputSchema.safeParse({
    name: form.name,
    cities: form.cities.split(/[\n,]/),
    firstKgPaisa: rupees('firstKg'),
    extraKgPaisa: rupees('extraKg'),
    freeOverPaisa: rupees('freeOver', true),
    codAllowed: form.codAllowed,
    etaMinDays: days('etaMin'),
    etaMaxDays: days('etaMax'),
    sortOrder: days('sortOrder'),
  });
  if (parsed.success && Object.keys(errors).length === 0) return { ok: true, data: parsed.data };
  for (const issue of parsed.success ? [] : parsed.error.issues) {
    const key = String(issue.path[0]);
    errors[ZONE_FIELDS[key] ?? key] ??= issue.message;
  }
  return { ok: false, errors };
}

/** A badge's colour in the admin's lists (components/admin/badge.tsx). */
export type BadgeTone = 'ok' | 'warn' | 'info' | 'neutral' | 'bad';

/** Two parcels to the number came back: checkout takes no more cash on delivery from it (`mustPayFirst`). */
const PREPAY_ONLY = { label: 'Prepay only', tone: 'bad' as const };

/**
 * The COD queue's columns for an order (design: cod-queue.html): the calls made so far, the last call's outcome, and
 * flags from the customer's other orders (new, returning, refused before, prepay only).
 */
export function queueCells(q: NonNullable<AdminOrderSummary['queue']>): {
  attempt: { label: string; tone: BadgeTone };
  lastCall: string;
  flags: { label: string; tone: BadgeTone }[];
} {
  return {
    attempt:
      q.calls === 0
        ? { label: 'New', tone: 'info' }
        : { label: `${q.calls} ${q.calls === 1 ? 'call' : 'calls'}`, tone: 'warn' },
    lastCall: q.lastCall ? CALL_OUTCOME_LABELS[q.lastCall.outcome] : 'Not called yet',
    flags: [
      ...(q.history.orders === 0 ? [{ label: 'New customer', tone: 'info' as const }] : []),
      ...(q.history.delivered > 0 ? [{ label: 'Returning customer', tone: 'ok' as const }] : []),
      ...(q.history.refused > 0 ? [{ label: `${q.history.refused} refused before`, tone: 'bad' as const }] : []),
      ...(mustPayFirst(q.history.refused) ? [PREPAY_ONLY] : []),
    ],
  };
}

/**
 * The customer's other orders by the same number, as labels beside their name (design: order-detail.html): a first
 * order says so; a refusal at the door, what COD shops watch for, is marked.
 */
export function historyBadges(h: AdminOrder['history']): { label: string; tone: BadgeTone }[] {
  if (h.orders === 0) return [{ label: 'First order', tone: 'neutral' }];
  return [
    { label: `${h.orders} other ${h.orders === 1 ? 'order' : 'orders'}`, tone: 'neutral' as const },
    ...(h.delivered ? [{ label: `${h.delivered} delivered`, tone: 'ok' as const }] : []),
    ...(h.refused ? [{ label: `${h.refused} refused at the door`, tone: 'bad' as const }] : []),
    ...(mustPayFirst(h.refused) ? [PREPAY_ONLY] : []),
    ...(h.cancelled ? [{ label: `${h.cancelled} cancelled`, tone: 'neutral' as const }] : []),
  ];
}

/** How the order is paid, for the list's Payment column: the method and where its money is. */
export function paymentBadge(o: { paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; status: OrderStatus }): {
  method: string;
  label: string;
  tone: BadgeTone;
} {
  const method =
    o.paymentMethod === 'COD'
      ? 'COD'
      : o.paymentMethod === 'BANK_TRANSFER'
        ? 'Bank transfer'
        : o.paymentMethod === 'JAZZCASH'
          ? 'JazzCash'
          : 'Easypaisa';
  if (o.paymentStatus === 'REFUNDED') return { method, label: 'Refunded', tone: 'neutral' };
  if (o.paymentStatus === 'PARTIALLY_REFUNDED') return { method, label: 'Part refunded', tone: 'neutral' };
  if (o.paymentStatus === 'PAID')
    return { method, label: o.paymentMethod === 'COD' ? 'Collected' : 'Paid', tone: 'ok' };
  if (o.paymentStatus === 'AWAITING_VERIFICATION') return { method, label: 'Receipt sent', tone: 'info' };
  if (o.status === 'CANCELLED') return { method, label: 'Not paid', tone: 'neutral' };
  return o.paymentMethod === 'COD'
    ? { method, label: 'To collect', tone: 'warn' }
    : { method, label: 'Not paid yet', tone: 'warn' };
}

/** Where the parcel is, for the list's Delivery column. */
export function deliveryBadge(o: { fulfilmentStatus: FulfilmentStatus; status: OrderStatus }): {
  label: string;
  tone: BadgeTone;
} {
  switch (o.fulfilmentStatus) {
    case 'DELIVERED':
      return { label: 'Delivered', tone: 'ok' };
    case 'RETURNED_TO_ORIGIN':
      return { label: 'Returned', tone: 'bad' };
    case 'SHIPPED':
      return { label: 'With courier', tone: 'info' };
    case 'PARTIALLY_SHIPPED':
      return { label: 'Part sent', tone: 'info' };
    case 'UNFULFILLED':
      return o.status === 'CANCELLED'
        ? { label: 'Not sent', tone: 'neutral' }
        : o.status === 'CONFIRMED'
          ? { label: 'To pack', tone: 'warn' }
          : { label: 'Waiting', tone: 'neutral' };
  }
}
