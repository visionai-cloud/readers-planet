'use client';

import { ShoppingBagIcon } from 'lucide-react';
import Link from 'next/link';
import { cartCount } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';

/** The header's cart: labelled in words, with the number of books (an unlabelled icon was a competitor's weak spot). */
export function CartLink() {
  const { cart } = useCart();
  const count = cartCount(cart);
  return (
    <Link
      href="/cart"
      aria-label={count ? `Cart, ${count === 1 ? '1 book' : `${count} books`}` : 'Cart, empty'}
      className="relative flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold hover:bg-soft"
    >
      <ShoppingBagIcon aria-hidden className="size-6" />
      <span className="hidden sm:inline">Cart</span>
      {count > 0 && (
        <span
          aria-hidden
          className="absolute top-0.5 left-6 min-w-5 rounded-full bg-marigold px-1 text-center text-xs leading-5 font-extrabold tabular-nums text-ink"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
