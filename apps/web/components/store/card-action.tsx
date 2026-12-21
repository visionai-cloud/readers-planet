'use client';

import type { Availability } from '@rp/shared/catalog';
import { MAX_CART_LINES, MAX_QUANTITY } from '@rp/shared/cart';
import { CheckIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { tryAddToCart } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { showToast } from './toast';

const BUTTON =
  'mt-1.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border-[1.5px] px-3 text-sm font-bold transition-[transform,background-color] duration-160 ease-spring active:scale-[.97] motion-reduce:active:scale-100 lg:text-[15px] lg:font-semibold';

/** The button under a book's card: what pressing it does depends on the stock (store.js STOCK). */
export const CARD_ACTION: Partial<Record<Availability['state'], string>> = {
  in_stock: 'Add to cart',
  on_order: 'Order now',
  preorder: 'Pre-order',
};

/**
 * Add to cart (Order now, Pre-order) under a card, confirmed on the button for a moment and in a toast with the way
 * to the cart. Out of stock: Notify me, a WhatsApp message asking to hear when it is back (there are no accounts to
 * send an alert to); nothing when WhatsApp isn't set up, or the book can't be ordered at all.
 */
export function CardAction({
  editionId,
  title,
  state,
  notifyHref,
}: {
  editionId: string;
  title: string;
  state: Availability['state'];
  notifyHref: string | null;
}) {
  const { update } = useCart();
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 2600);
    return () => clearTimeout(t);
  }, [added]);

  const label = CARD_ACTION[state];
  if (!label) {
    return state === 'out_of_stock' && notifyHref ? (
      <a
        href={notifyHref}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(BUTTON, 'border-line-strong hover:bg-soft')}
      >
        Notify me<span className="sr-only"> on WhatsApp when {title} is back</span>
      </a>
    ) : null;
  }

  const add = () => {
    if (addWithToast(update, editionId, title)) setAdded(true);
  };

  return (
    <button
      type="button"
      onClick={add}
      className={cn(
        BUTTON,
        added ? 'border-ok bg-ok-soft text-ok-ink' : 'border-ink bg-surface hover:bg-ink hover:text-paper',
      )}
    >
      {added ? (
        <>
          <CheckIcon aria-hidden className="size-[18px]" strokeWidth={2.6} />
          Added
        </>
      ) : (
        <>
          {label}
          <span className="sr-only">: {title}</span>
        </>
      )}
    </button>
  );
}

/**
 * Puts one copy in the cart and says so in a toast with the way to the cart; or says why it couldn't (the most copies
 * of one book, or of different books, for one order). True when it was added. For the card and Quick view.
 */
export function addWithToast(update: ReturnType<typeof useCart>['update'], editionId: string, title: string): boolean {
  let outcome: ReturnType<typeof tryAddToCart>['outcome'] = 'added';
  update((cart) => {
    const result = tryAddToCart(cart, editionId);
    outcome = result.outcome;
    return result.cart;
  });
  if (outcome === 'added') {
    showToast({ text: `${title} added`, done: true, action: { label: 'View cart', href: '/cart' } });
    return true;
  }
  showToast({
    text:
      outcome === 'most-copies'
        ? `You have ${MAX_QUANTITY} copies of ${title}, the most for one order.`
        : `Your cart has ${MAX_CART_LINES} different books, the most for one order.`,
    done: false,
    action: { label: 'View cart', href: '/cart' },
  });
  return false;
}
