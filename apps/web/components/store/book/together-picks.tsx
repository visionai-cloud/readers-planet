'use client';

import { formatPKR } from '@rp/shared';
import { MAX_CART_LINES } from '@rp/shared/cart';
import { CheckIcon } from 'lucide-react';
import { useState } from 'react';
import { BookCover } from '@/components/store/book-cover';
import type { TogetherPick } from '@/lib/also-bought';
import { tryAddToCart } from '@/lib/cart';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';

/**
 * "Often bought together" in the Added sheet (design: m-product.html): up to three books that the same orders held,
 * each put in the cart with one press ("+ Rs 950"). A book already in the cart says so instead.
 */
export function TogetherPicks({ picks, onAdded }: { picks: TogetherPick[]; onAdded: () => void }) {
  const { cart, update } = useCart();
  const [added, setAdded] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  if (picks.length === 0) return null;

  const add = (pick: TogetherPick) => {
    let outcome: ReturnType<typeof tryAddToCart>['outcome'] = 'added';
    update((c) => {
      const result = tryAddToCart(c, pick.editionId);
      outcome = result.outcome;
      return result.cart;
    });
    if (outcome !== 'added') {
      setProblem(`Your cart has ${MAX_CART_LINES} different books, the most for one order. Remove one to add this.`);
      return;
    }
    setProblem(null);
    setAdded((a) => [...a, pick.editionId]);
    onAdded();
  };

  return (
    <section aria-labelledby="together-picks" className="flex flex-col gap-2.5">
      <h3 id="together-picks" className="text-sm font-bold">
        Often bought together
      </h3>
      {/* `relative` keeps the buttons' screen-reader text inside the scroll box. */}
      <ul className="relative -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {picks.map((pick) => {
          const inCart = cart.some((line) => line.editionId === pick.editionId);
          const justAdded = added.includes(pick.editionId);
          return (
            <li key={pick.editionId} className="flex w-[120px] shrink-0 snap-start flex-col gap-1.5">
              <BookCover
                slug={pick.slug}
                title={pick.title}
                titleUr={pick.titleUr}
                author={pick.author}
                coverPath={pick.coverPath}
                sizes="120px"
              />
              <span className="line-clamp-2 text-[13px] leading-snug font-bold">{pick.title}</span>
              <button
                type="button"
                // In the cart already: it stays focusable (a disabled button loses focus) and does nothing.
                aria-disabled={inCart || undefined}
                onClick={() => !inCart && add(pick)}
                className={cn(
                  'mt-auto inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border-[1.5px] px-2 text-sm font-bold tabular-nums transition-[transform,background-color] duration-160 ease-spring active:scale-[.97] motion-reduce:active:scale-100',
                  inCart ? 'border-ok bg-ok-soft text-ok-ink' : 'border-ink bg-surface hover:bg-ink hover:text-paper',
                )}
              >
                {inCart ? (
                  <>
                    <CheckIcon aria-hidden className="size-4" strokeWidth={2.6} />
                    {justAdded ? 'Added' : 'In cart'}
                    <span className="sr-only">: {pick.title}</span>
                  </>
                ) : (
                  <>
                    + {formatPKR(pick.pricePaisa)}
                    <span className="sr-only">: add {pick.title} to your cart</span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
        {problem}
      </p>
    </section>
  );
}
