import type { AccountOrderSummary } from '@rp/shared/account';
import type { WorkCard } from '@rp/shared/catalog';
import { addCopies, type CartItem } from './cart';
import { bookHref } from './routes';

// The account pages' wording and choices: order filters and badges, and what the wishlist's buttons do.

export const ORDER_FILTERS = [
  ['all', 'All'],
  ['open', 'In progress'],
  ['delivered', 'Delivered'],
  ['closed', 'Cancelled and returns'],
] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number][0];

type OrderState = Pick<AccountOrderSummary, 'status' | 'fulfilmentStatus' | 'paymentMethod' | 'paymentStatus'>;

/** Which filter an order falls under (besides All). */
export function orderGroup(o: OrderState): Exclude<OrderFilter, 'all'> {
  if (o.status === 'CANCELLED' || o.fulfilmentStatus === 'RETURNED_TO_ORIGIN') return 'closed';
  if (o.status === 'COMPLETED' || o.fulfilmentStatus === 'DELIVERED') return 'delivered';
  return 'open';
}

export const parseOrderFilter = (v: unknown): OrderFilter =>
  ORDER_FILTERS.some(([key]) => key === v) ? (v as OrderFilter) : 'all';

export type BadgeTone = 'warn' | 'info' | 'ok' | 'neutral' | 'bad';

/** The order's state in a few words, for its badge, and the colour that goes with it. */
export function orderBadge(o: OrderState): { label: string; tone: BadgeTone } {
  // The parcel came back (which also closes the order).
  if (o.fulfilmentStatus === 'RETURNED_TO_ORIGIN') return { label: 'Returned to us', tone: 'neutral' };
  if (o.status === 'CANCELLED') {
    const refunded = o.paymentStatus === 'REFUNDED' || o.paymentStatus === 'PARTIALLY_REFUNDED';
    return { label: refunded ? 'Cancelled, refunded' : 'Cancelled', tone: 'neutral' };
  }
  if (o.status === 'COMPLETED' || o.fulfilmentStatus === 'DELIVERED') return { label: 'Delivered', tone: 'ok' };
  if (o.fulfilmentStatus === 'SHIPPED') return { label: 'Shipped', tone: 'info' };
  if (o.fulfilmentStatus === 'PARTIALLY_SHIPPED') return { label: 'Partly shipped', tone: 'info' };
  if (o.status === 'CONFIRMED') return { label: 'Being packed', tone: 'info' };
  if (o.paymentMethod === 'BANK_TRANSFER') {
    return o.paymentStatus === 'AWAITING_VERIFICATION'
      ? { label: 'Checking your receipt', tone: 'warn' }
      : { label: 'Waiting for your transfer', tone: 'warn' };
  }
  return { label: 'Waiting for our call', tone: 'warn' };
}

/** "Atomic Habits", or "Atomic Habits and 2 more". */
export function itemsTitle(items: { title: string }[]): string {
  const [first, ...rest] = items;
  if (!first) return 'Your order';
  return rest.length ? `${first.title} and ${rest.length} more` : first.title;
}

/**
 * The books a customer can review from an order (Write a review): each book once (a review covers every edition), only
 * once the order has reached them; books gone from the shop are left out.
 */
export function reviewableBooks(
  order: OrderState & Pick<AccountOrderSummary, 'items'>,
): { slug: string; title: string }[] {
  if (orderGroup(order) !== 'delivered') return [];
  const books = new Map<string, string>();
  for (const i of order.items) if (i.workSlug && !books.has(i.workSlug)) books.set(i.workSlug, i.title);
  return [...books].map(([slug, title]) => ({ slug, title }));
}

/** The order's books put back in the cart, each as many copies as before; ones no longer sold are left out. */
export function buyAgain(cart: CartItem[], items: AccountOrderSummary['items']): { cart: CartItem[]; added: number } {
  let next = cart;
  let added = 0;
  for (const item of items) {
    if (!item.editionId) continue;
    const r = addCopies(next, item.editionId, item.quantity);
    next = r.cart;
    added += r.added;
  }
  return { cart: next, added };
}

/** The wishlist's books that can go in the cart now (in stock), for Add all in stock to cart. */
export const inStockEditions = (cards: WorkCard[]) =>
  cards
    .filter((c) => c.edition.availability.state === 'in_stock' && c.edition.availability.canBuy)
    .map((c) => c.edition.id);

/** A WhatsApp message listing the wishlist: each title, its author and its page. */
export function wishlistShareText(cards: WorkCard[], origin: string): string {
  const lines = cards.map((c) => {
    const by = c.authors.map((a) => a.name).join(', ');
    return `• ${c.title}${by ? `, ${by}` : ''}: ${origin}${bookHref(c.slug)}`;
  });
  return ['My Readers Planet wishlist:', ...lines].join('\n');
}

type Place = { city: string; area: string; line1: string };
const same = (a: string, b: string) =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** Whether checkout's address is one already saved (so it isn't offered for saving again). */
export const isSavedAddress = (saved: Place[], p: Place) =>
  saved.some((s) => same(s.city, p.city) && same(s.area, p.area) && same(s.line1, p.line1));
