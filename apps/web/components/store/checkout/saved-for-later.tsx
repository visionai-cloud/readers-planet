'use client';

import { formatPKR } from '@rp/shared';
import { GUEST_WISHLIST_MAX } from '@rp/shared/account';
import { MAX_CART_LINES } from '@rp/shared/cart';
import type { WorkCard } from '@rp/shared/catalog';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { Button } from '@/components/ui/button';
import { addToCart, tryAddToCart, type CartItem } from '@/lib/cart';
import { editionLabel } from '@/lib/edition';
import { bookHref, SAVED_HREF } from '@/lib/routes';
import { setWishlisted, useAccount } from '@/lib/use-account';
import { showToast } from '../toast';

/** Books shown here at most; the rest are on the wishlist page. */
const SHOWN = 6;
/** The shadow of a cover lying beside its line. */
export const COVER_SHADOW = 'block rounded-[2px_5px_5px_2px] shadow-[0_10px_16px_-9px_rgb(70_20_32/0.55)]';

/**
 * Under the cart (design: Cart.dc.html): the wishlist's books not in the cart, each with Move to cart, which puts it in
 * the cart and takes it off the wishlist (Save for later, the other way round).
 */
export function SavedForLater({
  cart,
  update,
}: {
  cart: CartItem[];
  update: (change: (cart: CartItem[]) => CartItem[]) => void;
}) {
  const account = useAccount();
  // The cards API takes at most 50 books at a time; the wishlist page shows the rest.
  const slugs = [...account.wishlist].slice(0, GUEST_WISHLIST_MAX);
  const key = slugs.join(',');
  const [cards, setCards] = useState<WorkCard[]>([]);
  useEffect(() => {
    if (!key) return setCards([]);
    const controller = new AbortController();
    fetch(`/api/v1/cards?${new URLSearchParams({ slugs: key })}`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: WorkCard[] }>) : { items: [] }))
      .then((d) => setCards(d.items))
      .catch(() => {});
    return () => controller.abort();
  }, [key]);

  const saved = cards.filter((c) => account.wishlist.has(c.slug) && !cart.some((i) => i.editionId === c.edition.id));
  if (saved.length === 0) return null;

  const move = async (card: WorkCard) => {
    // A full cart takes nothing: the book stays on the wishlist, and the shopper is told why.
    if (tryAddToCart(cart, card.edition.id).outcome === 'cart-full') {
      return showToast({
        text: `Your cart has ${MAX_CART_LINES} different books, the most for one order. Remove one to add this.`,
        done: false,
      });
    }
    update((c) => addToCart(c, card.edition.id));
    const res = await setWishlisted(card.slug, false);
    showToast(
      res.ok
        ? { text: `Moved ${card.title} to your cart`, done: true }
        : { text: `${card.title} is in your cart. ${res.message}`, done: false },
    );
  };

  return (
    <section aria-labelledby="saved-for-later" className="mt-11 text-left">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="saved-for-later" className="font-serif text-[23px] leading-tight font-[650] lg:text-[27px]">
          Saved for later {account.wishlist.size <= GUEST_WISHLIST_MAX && `(${saved.length})`}
        </h2>
        {(saved.length > SHOWN || account.wishlist.size > GUEST_WISHLIST_MAX) && (
          <Link href={SAVED_HREF} className="font-bold underline underline-offset-4 hover:decoration-2">
            View all
          </Link>
        )}
      </div>
      <ul className="grid gap-[22px] sm:grid-cols-2">
        {saved.slice(0, SHOWN).map((card) => (
          <li key={card.slug} className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-4">
            <Link href={bookHref(card.slug)} tabIndex={-1} aria-hidden className={COVER_SHADOW}>
              <BookCover
                slug={card.slug}
                title={card.title}
                titleUr={card.titleUr}
                coverPath={card.edition.coverPath}
                sizes="64px"
              />
            </Link>
            <div className="flex min-w-0 flex-col items-start">
              <Link
                href={bookHref(card.slug)}
                className="line-clamp-2 font-serif text-[17.5px] leading-[1.22] font-[640] underline-offset-4 hover:underline"
              >
                {card.title}
              </Link>
              <span className="mt-0.5 text-[14.5px] text-ink-3">
                {[card.authors[0]?.name, editionLabel(card.edition.format, card.edition.languageCode)]
                  .filter(Boolean)
                  .join(', ')}
              </span>
              <strong className="mt-1 mb-2.5 tabular-nums">{formatPKR(card.edition.price.pricePaisa)}</strong>
              {card.edition.availability.canBuy ? (
                <Button type="button" variant="outline" size="sm" onClick={() => void move(card)}>
                  Move to cart<span className="sr-only"> {card.title}</span>
                </Button>
              ) : (
                <span className="text-sm text-ink-3">Not available now</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
