'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { addToCart, cartCount } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';

/** Add to cart, then say so right here, with the way to the cart (no popup). */
export function AddToCart({ editionId, title }: { editionId: string; title: string }) {
  const { cart, update } = useCart();
  const [added, setAdded] = useState(false);
  const inCart = cart.find((c) => c.editionId === editionId)?.quantity ?? 0;
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        className="w-full lg:w-auto lg:self-start lg:px-10"
        onClick={() => {
          update((c) => addToCart(c, editionId));
          setAdded(true);
        }}
      >
        Add to cart
      </Button>
      <p role="status" className="flex flex-wrap items-center gap-x-3 text-[15px] empty:hidden">
        {added && inCart > 0 && (
          <>
            <span>
              <strong className="text-ok">Added.</strong> {inCart === 1 ? title : `${inCart} copies of ${title}`} in
              your cart.
            </span>
            <Link href="/cart" className="font-semibold underline underline-offset-4">
              View cart ({cartCount(cart)})
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
