'use client';

import type { CheckoutQuote } from '@rp/shared/checkout';
import { useEffect, useState } from 'react';
import type { CartItem } from '@/lib/cart';
import { fetchQuote } from '@/lib/checkout-client';

/**
 * Today's prices for the cart (and delivery for `city`), fetched again whenever either changes. `quote` is undefined
 * while loading and null when the shop can't be reached; a quote for an older cart is never shown as current.
 */
export function useQuote(cart: CartItem[], ready: boolean, city?: string) {
  const key = JSON.stringify([cart, city ?? '']);
  const [state, setState] = useState<{ key: string; quote: CheckoutQuote | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ready || cart.length === 0) return;
    let live = true;
    void fetchQuote(cart, city).then((quote) => {
      if (live) setState({ key, quote });
    });
    return () => {
      live = false;
    };
    // `key` stands for the cart and city.
  }, [key, ready, attempt]);
  return {
    quote: state?.key === key ? state.quote : undefined,
    retry: () => setAttempt((n) => n + 1),
  };
}
