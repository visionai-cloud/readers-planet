'use client';

import { addSetToCart, buySetMessage } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { useHydrated } from '@/lib/use-hydrated';
import { showToast } from './toast';

/**
 * Buy the set (design: Author.dc.html): one copy of each book in the series that can be ordered, into the cart, and a
 * toast saying what went in. Books already in the cart keep their quantity.
 */
export function BuySetButton({
  series,
  editionIds,
  unavailable,
}: {
  series: string;
  /** The series' books that can be ordered, in reading order. */
  editionIds: string[];
  /** Books of the series that can't be ordered now. */
  unavailable: number;
}) {
  const { update } = useCart();
  const hydrated = useHydrated();
  if (editionIds.length === 0) return null;
  const buy = () => {
    let result = { added: 0, already: 0, left: 0 };
    update((cart) => {
      const { cart: next, ...counts } = addSetToCart(cart, editionIds);
      result = counts;
      return next;
    });
    showToast({
      text: buySetMessage({ ...result, unavailable }),
      done: result.added > 0,
      action: { label: 'View cart', href: '/cart' },
    });
  };
  return (
    <button
      type="button"
      onClick={buy}
      disabled={!hydrated}
      className="min-h-11 shrink-0 px-1 text-[15px] font-semibold underline underline-offset-4 hover:decoration-2 disabled:opacity-50"
    >
      Buy the set<span className="sr-only">: {series}</span>
    </button>
  );
}
