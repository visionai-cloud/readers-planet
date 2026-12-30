'use client';

import type { AccountOrderSummary } from '@rp/shared/account';
import { formatPKR } from '@rp/shared';
import { ChevronDownIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { buttonVariants } from '@/components/ui/button';
import { buyAgain, itemsTitle, orderBadge, orderGroup, reviewableBooks } from '@/lib/account';
import { plural } from '@/lib/cart';
import { writeReviewHref } from '@/lib/reviews';
import { cn } from '@/lib/utils';
import { useCart } from '@/lib/use-cart';
import { StatusStamp } from './status-stamp';

const PAYMENT = {
  COD: 'cash on delivery',
  BANK_TRANSFER: 'bank transfer',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa',
} as const;
const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/**
 * One order in the account: its books on a shelf, where it has got to as a stamp, and the way to its own page. A
 * finished order can be bought again.
 */
export function OrderCard({ order }: { order: AccountOrderSummary }) {
  const router = useRouter();
  const { update } = useCart();
  const [note, setNote] = useState<string | null>(null);
  const badge = orderBadge(order);
  const finished = orderGroup(order) !== 'open';
  const buyable = order.items.some((i) => i.editionId);
  // Delivered: each book can be reviewed (design: AccountOrders.dc.html's Write a review).
  const reviewable = reviewableBooks(order);

  const again = () => {
    let added = 0;
    update((cart) => {
      const r = buyAgain(cart, order.items);
      added = r.added;
      return r.cart;
    });
    if (added > 0) router.push('/cart');
    else setNote('These books are already in your cart, as many copies as we allow.');
  };

  const copies = order.items.reduce((n, i) => n + i.quantity, 0);
  const more = order.items.length - COVERS;

  return (
    <article
      aria-labelledby={`order-${order.number}`}
      className="grid grid-cols-[104px_minmax(0,1fr)] items-start gap-x-4 border-t border-line pt-6 sm:grid-cols-[210px_minmax(0,1fr)] sm:gap-x-9 lg:pt-8"
    >
      <div aria-hidden className="min-w-0">
        <div className="flex items-end gap-1.5 px-2 sm:gap-2 sm:px-3">
          {order.items.slice(0, COVERS).map((i, n) => (
            <div key={n} className="w-[41px] shrink-0 sm:w-[58px] shadow-[0_0_0_1.4px_var(--color-rose-line)]">
              <BookCover
                slug={i.workSlug ?? i.title}
                title={i.title}
                titleUr={i.titleUr}
                coverPath={i.coverPath}
                sizes="58px"
              />
            </div>
          ))}
          {more > 0 && (
            <span className="grid h-[62px] w-[42px] shrink-0 place-items-center max-sm:hidden rounded-t-[3px] border-2 border-b-0 border-dashed border-brand/70 font-serif text-lg font-[650] text-brand">
              +{more}
            </span>
          )}
        </div>
        <div className="board w-full" />
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="flex items-start justify-between gap-x-4 gap-y-3 max-sm:flex-col">
          <div className="min-w-0">
            <h2
              id={`order-${order.number}`}
              className="font-serif text-[23px] leading-tight font-[650] tracking-tight lg:text-[26px]"
            >
              Order{' '}
              <span translate="no" className="whitespace-nowrap">
                RP-{order.number}
              </span>
            </h2>
            <p className="mt-1 text-ink-3">
              Placed {DAY.format(new Date(order.placedAt))}, {PAYMENT[order.paymentMethod]}
            </p>
          </div>
          <StatusStamp tone={badge.tone}>{badge.label}</StatusStamp>
        </div>
        <p className="mt-3 line-clamp-2 text-[17px] font-[650] break-words">{itemsTitle(order.items)}</p>
        <p className="text-ink-3">
          {plural(copies, 'book')}, <strong className="text-ink tabular-nums">{formatPKR(order.totalPaisa)}</strong>
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2">
          <Link
            href={`/orders/${order.number}?t=${encodeURIComponent(order.token)}`}
            className={buttonVariants({ variant: 'outline', size: 'sm', className: 'px-5' })}
          >
            View details<span className="sr-only"> of order RP-{order.number}</span>
          </Link>
          {finished && buyable && (
            <button
              type="button"
              onClick={again}
              className={buttonVariants({ variant: 'outline', size: 'sm', className: 'px-5' })}
            >
              Buy again
            </button>
          )}
          {reviewable.length === 1 && (
            <Link href={writeReviewHref(reviewable[0]!.slug)} className={LINK}>
              Write a review<span className="sr-only"> of {reviewable[0]!.title}</span>
            </Link>
          )}
          {reviewable.length > 1 && (
            // Several books: one link each, opened in place (no script needed).
            <details className="group open:basis-full">
              <summary className={cn(LINK, 'cursor-pointer list-none [&::-webkit-details-marker]:hidden')}>
                Write a review
                <ChevronDownIcon
                  aria-hidden
                  className="ml-1 size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <ul className="flex flex-col pl-2">
                {reviewable.map((b) => (
                  <li key={b.slug}>
                    <Link href={writeReviewHref(b.slug)} className={cn(LINK, 'px-0')}>
                      {b.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <p role="status" className="mt-2 font-semibold text-ink-2 empty:hidden">
          {note}
        </p>
      </div>
    </article>
  );
}

/** Covers that stand on an order's board; the rest are counted. */
const COVERS = 2;
const LINK =
  'inline-flex min-h-11 items-center px-2 font-bold underline decoration-line-strong underline-offset-[5px] hover:decoration-current';
