'use client';

import { cartCount } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';

/** "Your cart (3)" for the phone bar; the count once the saved cart has loaded. */
export function CartTitle() {
  const { cart, ready } = useCart();
  const n = cartCount(cart);
  return <>Your cart{ready && n > 0 ? ` (${n})` : ''}</>;
}
