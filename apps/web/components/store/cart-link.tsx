'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cartCount } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';

/**
 * The header's cart: a red pill that says Cart and how many books are in it (an unlabelled icon was a competitor's weak
 * spot). The count pops when a book is added, not when the saved cart first appears.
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
      data-cart
      aria-label={count ? `Cart, ${count === 1 ? '1 book' : `${count} books`}` : 'Cart, empty'}
      className="inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full bg-primary pr-2 pl-[18px] text-[15px] font-bold text-primary-foreground transition-[transform,background-color] duration-160 ease-spring hover:bg-primary-hover active:scale-[.97]"
    >
      Cart
      <span
        key={bumps}
        aria-hidden
        className={cn(
          'inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-surface px-1.5 text-sm font-extrabold text-brand tabular-nums',
          bumps > 0 && 'animate-bump motion-reduce:animate-none',
        )}
      >
        {count}
      </span>
    </Link>
  );
}
