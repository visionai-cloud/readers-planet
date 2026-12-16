'use client';

import { MAX_CART_LINES, MAX_QUANTITY } from '@rp/shared/cart';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cartCount, tryAddToCart } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';

/** Add to cart, then say what happened right here, with the way to the cart (no popup). */
export function AddToCart({ editionId, title }: { editionId: string; title: string }) {
  const { cart, update } = useCart();
  const [outcome, setOutcome] = useState<ReturnType<typeof tryAddToCart>['outcome'] | null>(null);
  const inCart = cart.find((c) => c.editionId === editionId)?.quantity ?? 0;
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        className="w-full lg:w-auto lg:self-start lg:px-10"
        onClick={() =>
          update((c) => {
            const result = tryAddToCart(c, editionId);
            setOutcome(result.outcome);
            return result.cart;
          })
        }
      >
        Add to cart
      </Button>
      <p role="status" className="flex flex-wrap items-center gap-x-3 text-[15px] empty:hidden">
        {outcome === 'added' && inCart > 0 && (
          <span>
            <strong className="text-ok">Added.</strong> {inCart === 1 ? title : `${inCart} copies of ${title}`} in your
            cart.
          </span>
        )}
        {outcome === 'most-copies' && <span>You have {MAX_QUANTITY} copies in your cart, the most for one order.</span>}
        {outcome === 'cart-full' && (
          <span>Your cart has {MAX_CART_LINES} different books, the most for one order. Remove one to add this.</span>
        )}
        {outcome && (
          <Link href="/cart" className="font-semibold underline underline-offset-4">
            View cart ({cartCount(cart)})
          </Link>
        )}
      </p>
    </div>
  );
}
