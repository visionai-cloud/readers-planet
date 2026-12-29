'use client';

import { formatPKR } from '@rp/shared';
import type { WorkDetail } from '@rp/shared/catalog';
import { ratingLabel } from '@rp/shared/content';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { editionHref } from '@/lib/book';
import { lookInsideLink, lookInsideOf } from '@/lib/look-inside';
import { quickChoices } from '@/lib/quick-view';
import { bookHref } from '@/lib/routes';
import { STOCK_DOT, stockStatus } from '@/lib/stock';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { BookCover } from './book-cover';
import { addWithToast, CARD_ACTION } from './card-action';
import { WishlistButton } from './wishlist-button';

type Loaded = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; work: WorkDetail };
type Target = { slug: string; title: string; author: string | undefined; editionId: string };

// One Quick view for the whole page (in the store layout), opened by any card's button: a page of 48 cards carries one
// dialog, not 48. Books already opened are kept for this page's life, so opening one again doesn't fetch it again.
let target: Target | null = null;
const listeners = new Set<() => void>();
const loadedWorks = new Map<string, WorkDetail>();
const setTarget = (next: Target | null) => {
  target = next;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * A card's Quick view button (design: BookCard.dc.html): on its cover, shown on hover or keyboard focus, and only
 * where there is a mouse or trackpad (on a touch screen it would be an invisible target over the cover).
 */
export function QuickViewButton({ className, ...book }: Target & { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => setTarget(book)}
      className={cn(
        'absolute bottom-3 left-3 right-[62px] hidden h-[38px] items-center justify-center rounded-full bg-ink/90 text-sm font-semibold text-paper opacity-0 transition-opacity duration-120 group-hover:opacity-100 focus-visible:opacity-100 lg:pointer-fine:flex motion-reduce:transition-none',
        className,
      )}
    >
      Quick view<span className="sr-only"> of {book.title}</span>
    </button>
  );
}

/**
 * Quick view (design: QuickView.dc.html): the book's cover, price, editions, stock and Add to cart in a dialog over
 * the list, with the way to its full page. Mounted once, in the store layout; its details load when it opens.
 */
export function QuickViewHost() {
  const open = useSyncExternalStore(
    subscribe,
    () => target,
    () => null,
  );
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  useEffect(() => {
    if (!open) return;
    const known = loadedWorks.get(open.slug);
    if (known) return setLoaded({ state: 'ready', work: known });
    setLoaded({ state: 'loading' });
    const controller = new AbortController();
    fetch(`/api/v1/works/${encodeURIComponent(open.slug)}`, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const work = (await res.json()) as WorkDetail;
        loadedWorks.set(open.slug, work);
        setLoaded({ state: 'ready', work });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ state: 'failed' });
      });
    return () => controller.abort();
  }, [open]);

  const close = () => setTarget(null);
  return (
    <Dialog open={!!open} onOpenChange={(o) => !o && close()}>
      {open && (
        <DialogContent className="max-w-[900px] md:grid md:grid-cols-[minmax(0,392px)_1fr]">
          {loaded.state === 'ready' && loaded.work.slug === open.slug ? (
            <Details key={open.slug} work={loaded.work} editionId={open.editionId} onAdded={close} />
          ) : (
            <>
              <div aria-hidden className="hidden bg-soft md:block" />
              <div className="flex flex-col gap-3 p-6 pr-16 md:p-9 md:pr-20">
                <DialogTitle className="text-[28px] leading-tight font-bold md:text-[32px]">{open.title}</DialogTitle>
                {open.author && <p>by {open.author}</p>}
                {loaded.state === 'failed' ? (
                  <p role="alert" className="flex flex-col items-start gap-2 text-ink-2">
                    This book’s details couldn’t be loaded.
                    <Link href={bookHref(open.slug)} className="font-semibold text-ink underline">
                      Open its page
                    </Link>
                  </p>
                ) : (
                  <p role="status" className="text-ink-3">
                    Loading…
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

function Details({ work, editionId, onAdded }: { work: WorkDetail; editionId: string; onAdded: () => void }) {
  const { choices, chosen: first } = quickChoices(work, editionId);
  const [chosenId, setChosenId] = useState(first.id);
  const chosen = work.editions.find((e) => e.id === chosenId) ?? first;
  const { update } = useCart();
  const author = work.contributors.find((c) => c.role === 'AUTHOR')?.name;
  const stock = stockStatus(chosen.availability);
  const action = chosen.availability.canBuy ? CARD_ACTION[chosen.availability.state] : undefined;
  const rating = work.rating && ratingLabel(work.rating);
  const { price } = chosen;
  const look = lookInsideOf(chosen, process.env.COVERS_BASE_URL);
  const lookHref = `${editionHref(work, chosen.id)}#look-inside`;

  const add = () => {
    if (addWithToast(update, chosen.id, work.title)) onAdded();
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
        {look && (
          <Link href={lookHref} className="mt-4 text-sm font-semibold underline-offset-2 hover:underline">
            {lookInsideLink(look)}
          </Link>
        )}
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
                  c.id === chosen.id && 'border-ink bg-brand-soft font-semibold hover:bg-brand-soft',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-1 text-[15px]">
          <p className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2 rounded-full', STOCK_DOT[stock.tone])} />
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
        {look && (
          <Link href={lookHref} className="self-start font-semibold underline-offset-2 hover:underline md:hidden">
            {lookInsideLink(look)}
          </Link>
        )}
      </div>
    </>
  );
}
