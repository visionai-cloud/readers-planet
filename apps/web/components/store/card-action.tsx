'use client';

import type { Availability } from '@rp/shared/catalog';
import { MAX_CART_LINES, MAX_QUANTITY } from '@rp/shared/cart';
import { CheckIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { tryAddToCart } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { AlertButton } from './alerts/alert-button';
import { CARD_BUTTON } from './card-button';
import { showToast } from './toast';

/** The button under a book's card: what pressing it does depends on the stock (store.js STOCK). */
export const CARD_ACTION: Partial<Record<Availability['state'], string>> = {
  in_stock: 'Add to cart',
  on_order: 'Order now',
  preorder: 'Pre-order',
};

/**
 * Add to cart (Order now, Pre-order) under a card, confirmed on the button for a moment and in a toast with the way
 * to the cart. Out of stock: Notify me, the same back-in-stock alert as the book page's (a guest signs in first);
 * nothing when the book can't be ordered at all.
 */
export function CardAction({
  editionId,
  title,
  state,
  primary = false,
}: {
  editionId: string;
  title: string;
  state: Availability['state'];
  /** The one button that leads its section (the home page's top bestseller): filled, and only as wide as it needs. */
  primary?: boolean;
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
    return state === 'out_of_stock' ? (
      <AlertButton
        target={{ kind: 'BACK_IN_STOCK', editionId }}
        label="Notify me"
        setLabel="We’ll tell you"
        look="card"
        detail={`when ${title} is back`}
      />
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
        CARD_BUTTON,
        primary && 'w-auto px-7',
        added
          ? 'border-ok bg-ok-soft text-ok-ink'
          : primary
            ? 'border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover'
            : 'border-line-strong bg-surface hover:border-primary hover:bg-primary hover:text-primary-foreground',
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
