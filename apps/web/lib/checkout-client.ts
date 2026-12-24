import { formatPKR } from '@rp/shared';
import type { CheckoutQuote, OrderRequest, PlacedOrder, TrackedOrder } from '@rp/shared/checkout';
import { RECEIPT_MEDIA_TYPES, type PaymentMethods } from '@rp/shared/payments';
import type { CartItem } from './cart';

/** Today's prices, stock and (for a city) delivery for the cart; null when the shop can't be reached. */
export async function fetchQuote(
  items: CartItem[],
  city?: string,
  code?: string | null,
  fetchImpl: typeof fetch = fetch,
  giftWrap = false,
): Promise<CheckoutQuote | null> {
  try {
    const res = await fetchImpl('/api/v1/checkout/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ items, city, ...(code ? { code } : {}), ...(giftWrap ? { giftWrap } : {}) }),
    });
    return res.ok ? ((await res.json()) as CheckoutQuote) : null;
  } catch {
    return null;
  }
}

export type OrderResult =
  | { ok: true; order: PlacedOrder }
  | {
      ok: false;
      message: string;
      errors: Record<string, string>;
      cartChanged: boolean;
      /** Parcels to the number came back: no cash on delivery for it, it pays first. */
      payFirst?: boolean;
    };

/** Places the order. A failure says what to do: fix a field, check the cart again, or try again later. */
export async function submitOrder(order: OrderRequest, fetchImpl: typeof fetch = fetch): Promise<OrderResult> {
  try {
    const res = await fetchImpl('/api/v1/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(order),
    });
    const body = (await res.json().catch(() => null)) as
      | (PlacedOrder & { error?: { code?: string; message?: string; issues?: { path: string; message: string }[] } })
      | null;
    if (res.ok && body) return { ok: true, order: { number: body.number, token: body.token } };
    const error = body?.error;
    if (res.status === 400 && error?.issues?.length) {
      const errors: Record<string, string> = {};
      for (const issue of error.issues) errors[issue.path.replace(/^body\./, '').split('.')[0]!] ??= issue.message;
      return { ok: false, message: 'Check the highlighted fields.', errors, cartChanged: false };
    }
    if (res.status >= 500 || !error?.message) {
      return {
        ok: false,
        message: 'Something went wrong on our side. Your order wasn’t placed. Try again in a moment.',
        errors: {},
        cartChanged: false,
      };
    }
    return {
      ok: false,
      message: error.message,
      errors: {},
      cartChanged: error.code === 'CART_CHANGED',
      ...(error.code === 'PREPAY_REQUIRED' ? { payFirst: true } : {}),
    };
  } catch {
    return {
      ok: false,
      message: 'The shop can’t be reached. Check your connection and try again.',
      errors: {},
      cartChanged: false,
    };
  }
}

/** Finds an order by its number and phone: the order, or what to check (or that there were too many tries). */
export async function trackOrder(
  number: string,
  phone: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; order: TrackedOrder } | { ok: false; message: string; errors: Record<string, string> }> {
  try {
    const res = await fetchImpl('/api/v1/orders/track', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ number, phone }),
    });
    const body = (await res.json().catch(() => null)) as
      (TrackedOrder & { error?: { message?: string; issues?: { path: string; message: string }[] } }) | null;
    if (res.ok && body) return { ok: true, order: body };
    const error = body?.error;
    if (error?.issues?.length) {
      // Each field's own message, next to it.
      const errors: Record<string, string> = {};
      for (const issue of error.issues) errors[issue.path.replace(/^body\./, '')] ??= issue.message;
      return { ok: false, message: 'Check the highlighted fields.', errors };
    }
    return {
      ok: false,
      message: error?.message ?? 'Something went wrong on our side. Try again in a moment.',
      errors: {},
    };
  } catch {
    return { ok: false, message: 'The shop can’t be reached. Check your connection and try again.', errors: {} };
  }
}

/** How customers can pay now; no bank accounts when the shop can't be reached (cash on delivery still works). */
export async function fetchPaymentMethods(fetchImpl: typeof fetch = fetch): Promise<PaymentMethods> {
  try {
    const res = await fetchImpl('/api/v1/payment-methods', { headers: { accept: 'application/json' } });
    return res.ok ? ((await res.json()) as PaymentMethods) : { bankAccounts: [] };
  } catch {
    return { bankAccounts: [] };
  }
}

/** Sends a bank-transfer receipt with the order's link. A file of unknown type goes as bytes: the API reads it. */
export async function uploadReceipt(
  number: number,
  token: string,
  file: Blob,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const type = (RECEIPT_MEDIA_TYPES as readonly string[]).includes(file.type) ? file.type : 'application/octet-stream';
  try {
    const res = await fetchImpl(`/api/v1/orders/${number}/receipt?${new URLSearchParams({ token })}`, {
      method: 'POST',
      headers: { 'content-type': type, accept: 'application/json' },
      body: file,
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return {
      ok: false,
      message:
        res.status < 500 && body?.error?.message
          ? body.error.message
          : 'The receipt couldn’t be sent. Try again in a moment.',
    };
  } catch {
    return { ok: false, message: 'The shop can’t be reached. Check your connection and try again.' };
  }
}

/**
 * Whether the order can't be placed as the cart and city are: no prices yet, or any problem in the quote (a book out
 * of stock, a city with no delivery). The API refuses the order then, so Place order waits until it is fixed.
 */
export const orderBlocked = (quote: Pick<CheckoutQuote, 'problems'> | null | undefined) =>
  !quote || quote.problems.length > 0;

/**
 * The line under Cash on delivery at checkout. Not available for the number (it must pay first): the option doesn't say
 * why, so a choice staff made never reads as blame; the shop's own message beside Place order says why when it is the
 * parcels that came back.
 */
export function codDetail({
  available,
  cityTakesCod,
  city,
}: {
  available: boolean;
  cityTakesCod: boolean;
  city?: string;
}) {
  if (available) return 'Pay the rider when your books arrive.';
  if (!cityTakesCod) return `Not available in ${city} yet: pay by bank transfer.`;
  return 'Not available for this number: pay by bank transfer.';
}

/**
 * The total where phones see it (the bar at the foot, the summary at the top): with delivery once the city is known,
 * else the books less any discount, with delivery to come.
 */
export const checkoutTotal = (quote: Pick<CheckoutQuote, 'totalPaisa' | 'delivery'>) =>
  quote.delivery ? formatPKR(quote.totalPaisa) : `${formatPKR(quote.totalPaisa)} + delivery`;

/** Gift wrap's line in the summaries: its fee, or Free (the shop can wrap for nothing). */
export const giftWrapFee = (paisa: number) => (paisa ? formatPKR(paisa) : 'Free');
