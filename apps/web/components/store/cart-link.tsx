'use client';

import { ShoppingBagIcon, ShoppingCartIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cartCount } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';

/**
 * The header's cart, labelled in words with the number of books (an unlabelled icon was a competitor's weak spot).
 * Phones: the icon over "Cart", a marigold count on its corner. Desktop: "Cart" and the count in an ink pill. The count
 * pops when a book is added, not when the saved cart first appears.
 */
export function CartLink() {
  const { cart, ready } = useCart();
  const count = cartCount(cart);
  // Each addition remounts the count under a new key, which restarts its animation.
  const [bumps, setBumps] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (last.current != null && count > last.current) setBumps((b) => b + 1);
    last.current = count;
  }, [ready, count]);

  return (
    <Link
      href="/cart"
      aria-label={count ? `Cart, ${count === 1 ? '1 book' : `${count} books`}` : 'Cart, empty'}
      className="relative inline-flex h-12 min-w-12 flex-col items-center justify-center gap-px rounded-[10px] px-1 text-[11px] font-bold hover:bg-soft active:scale-[.97] lg:min-h-11 lg:flex-row lg:gap-2 lg:px-2 lg:text-base lg:font-medium"
    >
      <ShoppingCartIcon aria-hidden className="size-[22px] lg:hidden" strokeWidth={1.8} />
      <ShoppingBagIcon aria-hidden className="hidden size-[22px] lg:block" strokeWidth={1.8} />
      Cart
      {count > 0 && (
        <span
          key={bumps}
          aria-hidden
          className={cn(
            'absolute top-0.5 right-0.5 inline-flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-marigold px-[5px] text-[11px] font-extrabold tabular-nums text-ink lg:static lg:h-[22px] lg:min-w-[22px] lg:bg-ink lg:px-1.5 lg:text-xs lg:font-bold lg:text-paper',
            bumps > 0 && 'animate-bump motion-reduce:animate-none',
          )}
        >
          {count}
        </span>
      )}
    </Link>
  );
}
