// Limits from the zod-free module: the header's cart count loads this on every store page.
import { MAX_CART_LINES, MAX_QUANTITY } from '@rp/shared/cart';

// The cart lives in the browser (localStorage): which editions, and how many. Prices, stock and delivery come from
// the API each time (POST /api/v1/checkout/quote), so a stale cart never shows a stale price.

export interface CartItem {
  editionId: string;
  quantity: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clamp = (n: number) => Math.min(MAX_QUANTITY, Math.max(0, n));

/** A saved cart, cleaned: valid ids, whole quantities from 1 to 10, each edition once, at most 30 lines. */
export function readCart(raw: string | null): CartItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const cart: CartItem[] = [];
  for (const item of parsed as Partial<CartItem>[]) {
    if (typeof item?.editionId !== 'string' || !UUID.test(item.editionId)) continue;
    if (!Number.isInteger(item.quantity) || item.quantity! < 1) continue;
    if (cart.some((c) => c.editionId === item.editionId) || cart.length >= MAX_CART_LINES) continue;
    cart.push({ editionId: item.editionId, quantity: clamp(item.quantity!) });
  }
  return cart;
}

/** One more of a book (up to 10), or the book added; a full cart (30 books) stays as it is. */
export function addToCart(cart: CartItem[], editionId: string): CartItem[] {
  if (cart.some((c) => c.editionId === editionId))
    return setQuantity(cart, editionId, (quantityOf(cart, editionId) ?? 0) + 1);
  return cart.length >= MAX_CART_LINES ? cart : [...cart, { editionId, quantity: 1 }];
}

const quantityOf = (cart: CartItem[], editionId: string) => cart.find((c) => c.editionId === editionId)?.quantity;

/** A book's quantity, up to 10; 0 removes it. */
export function setQuantity(cart: CartItem[], editionId: string, quantity: number): CartItem[] {
  const q = clamp(Math.floor(quantity));
  if (q === 0) return removeFromCart(cart, editionId);
  return cart.map((c) => (c.editionId === editionId ? { ...c, quantity: q } : c));
}

export const removeFromCart = (cart: CartItem[], editionId: string) => cart.filter((c) => c.editionId !== editionId);

/**
 * A removed book back at its place (Undo), with its quantity. Nothing changes if it is in the cart again already (added
 * meanwhile) or the cart is full.
 */
export function restoreToCart(cart: CartItem[], item: CartItem, index: number): CartItem[] {
  if (cart.some((c) => c.editionId === item.editionId) || cart.length >= MAX_CART_LINES) return cart;
  return [...cart.slice(0, index), item, ...cart.slice(index)];
}

/** Books in the cart, counting copies. */
export const cartCount = (cart: CartItem[]) => cart.reduce((n, c) => n + c.quantity, 0);

/** Adding a book, and what happened: added, or not (it already has the most copies, or the cart is full). */
export function tryAddToCart(
  cart: CartItem[],
  editionId: string,
): { cart: CartItem[]; outcome: 'added' | 'most-copies' | 'cart-full' } {
  const quantity = quantityOf(cart, editionId);
  if (quantity != null && quantity >= MAX_QUANTITY) return { cart, outcome: 'most-copies' };
  if (quantity == null && cart.length >= MAX_CART_LINES) return { cart, outcome: 'cart-full' };
  return { cart: addToCart(cart, editionId), outcome: 'added' };
}

/**
 * Adding several copies of a book (the book page's quantity), up to 10 in the cart: how many were added, and why
 * none or fewer were (the most copies already, or a full cart).
 */
export function addCopies(
  cart: CartItem[],
  editionId: string,
  copies: number,
): { cart: CartItem[]; added: number; outcome: 'added' | 'most-copies' | 'cart-full' } {
  const have = quantityOf(cart, editionId);
  if (have == null && cart.length >= MAX_CART_LINES) return { cart, added: 0, outcome: 'cart-full' };
  const added = Math.min(Math.max(1, Math.floor(copies)), MAX_QUANTITY - (have ?? 0));
  if (added <= 0) return { cart, added: 0, outcome: 'most-copies' };
  const next = have == null ? [...cart, { editionId, quantity: added }] : setQuantity(cart, editionId, have + added);
  return { cart: next, added, outcome: added < copies ? 'most-copies' : 'added' };
}

/** What the sale prices take off the cart, in paisa: each line's normal price less its sale price, per copy. */
export const cartSavings = (lines: { unitPricePaisa: number; wasPaisa: number | null; quantity: number }[]) =>
  lines.reduce((n, l) => n + (l.wasPaisa == null ? 0 : (l.wasPaisa - l.unitPricePaisa) * l.quantity), 0);

/**
 * Buy the set (an author's page): one copy of each edition not in the cart yet, in the order given, until the cart is
 * full. How many were added, how many were in the cart already, and how many a full cart left out.
 */
export function addSetToCart(
  cart: CartItem[],
  editionIds: string[],
): { cart: CartItem[]; added: number; already: number; left: number } {
  let next = cart;
  let added = 0;
  let already = 0;
  let left = 0;
  for (const id of editionIds) {
    if (next.some((c) => c.editionId === id)) already++;
    else if (next.length >= MAX_CART_LINES) left++;
    else {
      next = [...next, { editionId: id, quantity: 1 }];
      added++;
    }
  }
  return { cart: next, added, already, left };
}

/**
 * What Buy the set says: how many books went into the cart, how many were in it already, how many a full cart left
 * out, and how many of the series can't be ordered now (out of stock).
 */
export function buySetMessage({
  added,
  already,
  left,
  unavailable,
}: {
  added: number;
  already: number;
  left: number;
  unavailable: number;
}): string {
  if (added === 0 && left === 0 && unavailable === 0) return 'They’re all in your cart already.';
  return [
    added ? `${added} ${added === 1 ? 'book' : 'books'} added to your cart.` : 'Nothing added to your cart.',
    already ? `${already} ${already === 1 ? 'was' : 'were'} in it already.` : '',
    left ? `${left} didn’t fit: an order takes up to ${MAX_CART_LINES} different books.` : '',
    unavailable ? `${unavailable} can’t be ordered now.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** `1 book`, `2 books`. */
export const plural = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
