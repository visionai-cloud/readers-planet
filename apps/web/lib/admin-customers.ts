import { formatPakistaniMobile } from '@rp/shared';
import {
  adminCustomersQuerySchema,
  type AdminCustomer,
  type AdminCustomersQuery,
  type CustomerNoteView,
  type CustomerPrepay,
} from '@rp/shared/admin-customers';
import { PREPAY_AFTER_REFUSALS } from '@rp/shared/checkout';
import { ordersHref } from './admin-orders';
import type { SearchParams } from './listing';

// The admin's customers screen (design: admin/customers.html): its addresses, and how a customer's record reads.

const DEFAULTS = adminCustomersQuerySchema.parse({});

/** The list's query from the address bar; each malformed value falls back to its default. */
export function parseCustomersQuery(params: SearchParams): AdminCustomersQuery {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const field = <K extends keyof AdminCustomersQuery>(key: K): Partial<AdminCustomersQuery> => {
    const parsed = adminCustomersQuerySchema.shape[key].safeParse(one(params[key]));
    return parsed.success && parsed.data !== undefined ? { [key]: parsed.data } : {};
  };
  return {
    ...DEFAULTS,
    ...field('q'),
    ...field('city'),
    ...field('refused'),
    ...field('account'),
    ...field('sort'),
    ...field('page'),
  };
}

const FILTERS = ['city', 'refused', 'account'] as const;

/** The search, filters and sort as query parameters; `all` keeps the defaults (the API's own address). */
function params(q: Partial<AdminCustomersQuery>, all = false) {
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  for (const key of FILTERS) {
    const value = q[key];
    if (value) p.set(key, value);
  }
  if (q.sort && (all || q.sort !== DEFAULTS.sort)) p.set('sort', q.sort);
  return p;
}

export function customersHref(q: Partial<AdminCustomersQuery>): string {
  const p = params(q);
  if (q.page && q.page !== 1) p.set('page', String(q.page));
  const s = p.toString();
  return `/admin/customers${s ? `?${s}` : ''}`;
}

export const customersApiPath = (q: AdminCustomersQuery) => {
  const p = params(q, true);
  p.set('page', String(q.page));
  return `v1/admin/customers?${p}`;
};

/** The list on screen as a CSV file, every page of it (same-site, with the session cookie). */
export const customersExportHref = (q: AdminCustomersQuery) => `/api/v1/admin/customers/export?${params(q, true)}`;

/** Whether any filter is set (the Clear link). */
export const hasCustomerFilters = (q: AdminCustomersQuery) => FILTERS.some((key) => q[key]);

/** `4 orders · 2 delivered · 1 refused · 1 cancelled`, leaving out what never happened. */
export function customerOrdersLine(c: Pick<AdminCustomer, 'orders' | 'delivered' | 'refused' | 'cancelled'>) {
  return [
    `${c.orders} ${c.orders === 1 ? 'order' : 'orders'}`,
    ...(c.delivered ? [`${c.delivered} delivered`] : []),
    ...(c.refused ? [`${c.refused} refused`] : []),
    ...(c.cancelled ? [`${c.cancelled} cancelled`] : []),
  ].join(' · ');
}

/** Every order from their number, in the orders list. */
export const customerOrdersHref = (c: Pick<AdminCustomer, 'phone'>) =>
  ordersHref({ view: 'all', q: formatPakistaniMobile(c.phone) });

/** A WhatsApp chat with them, nothing typed. */
export const whatsappChatHref = (phone: string) => `https://wa.me/${phone.replace(/^\+/, '')}`;

const DAY = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
/** `2 Dec 2026`, Pakistan's day. */
export const customerDay = (iso: string) => DAY.format(new Date(iso));

/** The line under a customer's Prepay only switch: why the number must pay first (or needn't), and who chose. */
export function prepayNote(prepay: CustomerPrepay): string {
  const rule = `Set by itself after ${PREPAY_AFTER_REFUSALS} refused parcels.`;
  const s = prepay.staff;
  if (s?.choice === 'lifted') {
    return `Lifted by ${s.by ?? 'staff'} on ${customerDay(s.at)}: pays on delivery again until another parcel comes back.`;
  }
  if (s) return `Set by ${s.by ?? 'staff'} on ${customerDay(s.at)}. Checkout offers bank transfer only.`;
  return prepay.on ? `${rule} Checkout offers bank transfer only.` : `Pays on delivery or by bank transfer. ${rule}`;
}

/** What the Prepay only switch shows: a save's answer (`local`) until the list brings the customer back (`seen`). */
export interface PrepayView {
  local: CustomerPrepay | null;
  seen: CustomerPrepay;
}
/** The view when the list gives the customer's prepay state: new data from the list replaces a save's answer, whatever it says. */
export const prepayView = (v: PrepayView, fromList: CustomerPrepay): PrepayView =>
  fromList === v.seen ? v : { local: null, seen: fromList };

const NOTES_SEEN_BY = 'Only staff see notes: here, and on this customer’s orders.';

/** `Last changed by Ayesha on 23 Dec 2026.` */
export const noteChanged = (note: CustomerNoteView) =>
  `Last changed by ${note.by ?? 'staff'} on ${customerDay(note.at)}.`;

/** The line under a customer's Notes: who last changed them and when, and who sees them. */
export const customerNoteLine = (note: CustomerNoteView | null) =>
  note ? `${noteChanged(note)} ${NOTES_SEEN_BY}` : NOTES_SEEN_BY;

/** The Notes box: its text, and the notes the list last gave (staff may have typed since). */
export interface NoteDraft {
  text: string;
  seen: string;
}
/**
 * The box when the list gives the customer's notes: newer notes (a colleague's, or this box's save coming back) replace
 * the text unless staff have typed since; typing is never lost.
 */
export const noteDraft = (d: NoteDraft, fromList: string): NoteDraft =>
  fromList === d.seen ? d : { text: d.text === d.seen ? fromList : d.text, seen: fromList };
