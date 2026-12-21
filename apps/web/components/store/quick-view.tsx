'use client';

import { formatPKR } from '@rp/shared';
import type { WorkDetail } from '@rp/shared/catalog';
import { ratingLabel } from '@rp/shared/content';
import { MAX_CART_LINES, MAX_QUANTITY } from '@rp/shared/cart';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { editionHref } from '@/lib/book';
import { tryAddToCart } from '@/lib/cart';
import { quickChoices } from '@/lib/quick-view';
import { stockStatus, type StockTone } from '@/lib/stock';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { BookCover } from './book-cover';
import { showToast } from './toast';
import { WishlistButton } from './wishlist-button';

const DOT: Record<StockTone, string> = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' };
const ACTION = { in_stock: 'Add to cart', on_order: 'Order now', preorder: 'Pre-order' } as const;

type Loaded = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; work: WorkDetail };

/**
 * Quick view (design: QuickView.dc.html): the book's cover, price, editions, stock and Add to cart in a dialog over
 * the list, with the way to its full page. Desktop: a button on the card's cover, shown on hover or keyboard focus.
 * The book's details load when it opens.
 */
export function QuickView({
  slug,
  title,
  author,
  editionId,
  className,
}: {
  slug: string;
  title: string;
  author: string | undefined;
  editionId: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  const load = async () => {
    setLoaded({ state: 'loading' });
    try {
      const res = await fetch(`/api/v1/works/${encodeURIComponent(slug)}`, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(String(res.status));
      setLoaded({ state: 'ready', work: (await res.json()) as WorkDetail });
    } catch {
      setLoaded({ state: 'failed' });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void load();
        }}
        className={cn(
          'absolute inset-x-[22px] bottom-3 hidden h-[38px] items-center justify-center rounded-lg bg-ink/90 text-sm font-semibold text-paper opacity-0 transition-opacity duration-120 group-hover:opacity-100 focus-visible:opacity-100 lg:flex motion-reduce:transition-none',
          className,
        )}
      >
        Quick view<span className="sr-only"> of {title}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[900px] md:grid md:grid-cols-[minmax(0,392px)_1fr]">
          {loaded.state === 'ready' ? (
            <Details work={loaded.work} editionId={editionId} onAdded={() => setOpen(false)} />
          ) : (
            <>
              <div aria-hidden className="hidden bg-soft md:block" />
              <div className="flex flex-col gap-3 p-6 pr-16 md:p-9 md:pr-20">
                <DialogTitle className="text-[28px] leading-tight font-bold md:text-[32px]">{title}</DialogTitle>
                {author && <p>by {author}</p>}
                {loaded.state === 'loading' ? (
                  <p role="status" className="text-ink-3">
                    Loading…
                  </p>
                ) : (
                  <p role="alert" className="flex flex-col items-start gap-2 text-ink-2">
                    This book’s details couldn’t be loaded.
                    <Link href={`/books/${encodeURIComponent(slug)}`} className="font-semibold text-ink underline">
                      Open its page
                    </Link>
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Details({ work, editionId, onAdded }: { work: WorkDetail; editionId: string; onAdded: () => void }) {
  const { choices, chosen: first } = quickChoices(work, editionId);
  const [chosenId, setChosenId] = useState(first.id);
  const chosen = work.editions.find((e) => e.id === chosenId) ?? first;
  const { update } = useCart();
  const author = work.contributors.find((c) => c.role === 'AUTHOR')?.name;
  const stock = stockStatus(chosen.availability);
  const action = chosen.availability.canBuy ? ACTION[chosen.availability.state as keyof typeof ACTION] : undefined;
  const rating = work.rating && ratingLabel(work.rating);
  const { price } = chosen;

  const add = () => {
    let outcome: ReturnType<typeof tryAddToCart>['outcome'] = 'added';
    update((cart) => {
      const result = tryAddToCart(cart, chosen.id);
      outcome = result.outcome;
      return result.cart;
    });
    if (outcome === 'added') {
      showToast({ text: `${work.title} added`, done: true, action: { label: 'View cart', href: '/cart' } });
      onAdded();
    } else {
      showToast({
        text:
          outcome === 'most-copies'
            ? `You have ${MAX_QUANTITY} copies of ${work.title}, the most for one order.`
            : `Your cart has ${MAX_CART_LINES} different books, the most for one order.`,
        done: false,
        action: { label: 'View cart', href: '/cart' },
      });
    }
  };

  return (
    <>
      <div className="hidden flex-col items-center justify-center bg-soft px-10 py-12 md:flex">
        <div className="w-[230px]">
          <BookCover
            slug={work.slug}
            title={work.title}
            titleUr={work.titleUr}
            author={author}
            coverPath={chosen.coverPath}
            sizes="230px"
          />
        </div>
        <div aria-hidden className="h-3 w-[282px] bg-shelf" />
      </div>
      <div className="flex min-w-0 flex-col gap-4 p-6 pr-16 md:p-9 md:pr-20">
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-[28px] leading-tight font-bold break-words md:text-[32px]">
            {work.title}
          </DialogTitle>
          {author && (
            <p>
              by <span className="font-semibold">{author}</span>
            </p>
          )}
          {rating && (
            <p className="text-sm text-ink-2">
              <span aria-hidden className="text-star">
                ★{' '}
              </span>
              {rating.value} from {rating.count}
            </p>
          )}
        </div>
        <p className="flex flex-wrap items-baseline gap-x-2.5">
          <span className="text-[28px] font-extrabold tabular-nums">{formatPKR(price.pricePaisa)}</span>
          {price.wasPaisa != null && (
            <>
              <s className="text-ink-3 tabular-nums">
                <span className="sr-only">was </span>
                {formatPKR(price.wasPaisa)}
              </s>
              {price.percentOff != null && (
                <span className="rounded-md bg-bad-soft px-1.5 py-0.5 text-sm font-bold text-bad">
                  −{price.percentOff}%
                </span>
              )}
            </>
          )}
        </p>
        {choices.length > 1 && (
          <div role="group" aria-label="Edition" className="flex flex-wrap gap-2.5">
            {choices.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === chosen.id}
                onClick={() => setChosenId(c.id)}
                className={cn(
                  'min-h-11 rounded-[10px] border-[1.5px] border-input px-3.5 text-[15px] hover:bg-soft',
                  c.id === chosen.id && 'border-ink bg-marigold-soft font-semibold hover:bg-marigold-soft',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-1 text-[15px]">
          <p className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2 rounded-full', DOT[stock.tone])} />
            {stock.label}
          </p>
          <p className="text-ink-2">Cash on delivery available.</p>
        </div>
        <div className="flex items-center gap-2.5">
          {action ? (
            <Button type="button" className="h-[52px] flex-1 text-[17px]" onClick={add}>
              {action}
            </Button>
          ) : (
            <p className="flex-1 text-ink-2">This edition can’t be ordered now.</p>
          )}
          <WishlistButton slug={work.slug} title={work.title} variant="icon" />
        </div>
        <Link
          href={editionHref(work, chosen.id)}
          className="self-start font-semibold underline-offset-2 hover:underline"
        >
          See full details{work.editions.length > 1 ? `, all ${work.editions.length} editions` : ''}
        </Link>
      </div>
    </>
  );
}
