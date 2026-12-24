'use client';

import type { CheckoutQuote } from '@rp/shared/checkout';
import { useEffect, useState } from 'react';
import type { CartItem } from '@/lib/cart';
import { fetchQuote } from '@/lib/checkout-client';

/**
 * Today's prices for the cart (and delivery for `city`, a discount `code`, and gift wrap), fetched again whenever any
 * changes. `quote` is undefined
 * while loading and null when the shop can't be reached; a quote for an older cart is never shown as current (`latest`
 * is the last one, for a page to keep on screen, marked as updating, while the new one loads). Books
 * the shop no longer sells are taken out of the cart, and counted in `removed` so the page can say so.
 */
export function useQuote(
  cart: CartItem[],
  ready: boolean,
  update: (change: (cart: CartItem[]) => CartItem[]) => void,
  city?: string,
  code?: string | null,
  giftWrap = false,
) {
  const key = JSON.stringify([cart, city ?? '', code ?? '', giftWrap]);
  const [state, setState] = useState<{ key: string; quote: CheckoutQuote | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [removed, setRemoved] = useState(0);
  useEffect(() => {
    if (!ready || cart.length === 0) return;
    let live = true;
    void fetchQuote(cart, city, code, fetch, giftWrap).then((quote) => {
      if (!live) return;
      if (quote?.removed.length) {
        const gone = new Set(quote.removed);
        setRemoved((n) => n + quote.removed.length);
        update((c) => c.filter((i) => !gone.has(i.editionId)));
        return; // The smaller cart is quoted next.
      }
      setState({ key, quote });
    });
    return () => {
      live = false;
    };
    // `key` stands for the cart, city, code and gift wrap.
  }, [key, ready, attempt]);
  return {
    quote: state?.key === key ? state.quote : undefined,
    latest: state?.quote,
    removed,
    retry: () => setAttempt((n) => n + 1),
  };
}
