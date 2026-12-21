'use client';

import type { WorkCard } from '@rp/shared/catalog';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { inStockEditions, wishlistShareText } from '@/lib/account';
import { addCopies } from '@/lib/cart';
import { keepShownOnly, useAccount } from '@/lib/use-account';
import { useCart } from '@/lib/use-cart';
import { showToast } from '../toast';

/** Whether a book is still on the wishlist: until the account loads, what the page was rendered with. */
function useStillOn(slug: string) {
  const account = useAccount();
  return account.status === 'loading' || account.wishlist.has(slug);
}

/** A card on the wishlist page, gone once its heart takes it off. */
export function WishlistItem({ slug, children }: { slug: string; children: ReactNode }) {
  return useStillOn(slug) ? <li className="flex min-w-0 flex-col">{children}</li> : null;
}

/** "Wishlist (4)", counting what is left on it. */
export function WishlistHeading({ initial }: { initial: number }) {
  const account = useAccount();
  const n = account.status === 'loading' ? initial : account.wishlist.size;
  return (
    <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
      Wishlist <span className="font-serif text-xl font-semibold text-ink-3 lg:text-2xl">({n})</span>
    </h1>
  );
}

/** Share the list on WhatsApp (to anyone the customer chooses), and put every book in stock in the cart. */
export function WishlistActions({ cards, origin }: { cards: WorkCard[]; origin: string }) {
  const account = useAccount();
  const { update } = useCart();
  const [busy, setBusy] = useState(false);
  const left = account.status === 'loading' ? cards : cards.filter((c) => account.wishlist.has(c.slug));
  const ready = inStockEditions(left);

  const addAll = () => {
    setBusy(true);
    let added = 0;
    update((cart) => {
      let next = cart;
      for (const id of ready) {
        const r = addCopies(next, id, 1);
        next = r.cart;
        added += r.added;
      }
      return next;
    });
    setBusy(false);
    showToast(
      added
        ? {
            text: `Added ${added === 1 ? '1 book' : `${added} books`} to your cart`,
            done: true,
            action: { label: 'View cart', href: '/cart' },
          }
        : { text: 'Those books are already in your cart.', done: false },
    );
  };

  if (left.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2.5">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(wishlistShareText(left, origin))}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        Share list on WhatsApp
      </a>
      <Button type="button" size="sm" onClick={addAll} disabled={busy || ready.length === 0}>
        {ready.length === 0 ? 'Nothing in stock yet' : 'Add all in stock to cart'}
      </Button>
    </div>
  );
}

/** Said once the last book has been taken off, in place of the cards. */
export function WishlistEmptied() {
  const account = useAccount();
  if (account.status === 'loading' || account.wishlist.size > 0) return null;
  return (
    <p role="status" className="rounded-[14px] border border-line bg-surface px-5 py-8 text-center text-ink-2">
      Your wishlist is empty. Tap the heart on any book to keep it here.
    </p>
  );
}

/** On a guest's wishlist page: books the shop no longer shows drop off this browser's list, so they stop counting. */
export function KeepShownOnly({ slugs }: { slugs: string[] }) {
  useEffect(() => keepShownOnly(slugs), [slugs]);
  return null;
}
