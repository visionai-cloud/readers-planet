'use client';

import type { AccountOrderSummary } from '@rp/shared/account';
import { formatPKR } from '@rp/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/admin/badge';
import { BookCover } from '@/components/store/book-cover';
import { buttonVariants } from '@/components/ui/button';
import { buyAgain, itemsTitle, orderBadge, orderGroup, reviewableBooks } from '@/lib/account';
import { writeReviewHref } from '@/lib/reviews';
import { cn } from '@/lib/utils';
import { useCart } from '@/lib/use-cart';

const PAYMENT = {
  COD: 'Cash on delivery',
  BANK_TRANSFER: 'Bank transfer',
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
 * One order in the account (design: AccountOrders.dc.html): its number, date, total and payment, where it has got to,
 * its books, and the way to its own page. A finished order can be bought again.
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

  return (
    <article
      aria-labelledby={`order-${order.number}`}
      className="overflow-hidden rounded-[14px] border border-line bg-surface"
    >
      <header className="flex flex-wrap items-center gap-x-7 gap-y-1.5 border-b border-line bg-paper px-5 py-3.5 text-sm text-ink-2">
        <h2 id={`order-${order.number}`} className="font-sans text-sm font-normal">
          Order <strong className="font-bold text-ink">RP-{order.number}</strong>
        </h2>
        <span>
          Placed <span className="text-ink">{DAY.format(new Date(order.placedAt))}</span>
        </span>
        <span>
          Total <strong className="font-bold text-ink">{formatPKR(order.totalPaisa)}</strong>
        </span>
        <span>
          Payment <span className="text-ink">{PAYMENT[order.paymentMethod]}</span>
        </span>
        <span className="sm:ml-auto">
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </span>
      </header>
      <div className="flex flex-wrap items-center gap-4 px-5 py-[18px]">
        <div aria-hidden className="flex shrink-0 gap-2">
          {order.items.slice(0, 2).map((i, n) => (
            <BookCover
              key={n}
              slug={i.title}
              title={i.title}
              titleUr={null}
              coverPath={i.coverPath}
              sizes="40px"
              bare
              className="h-[60px] w-10"
            />
          ))}
        </div>
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
          <p className="line-clamp-2 font-serif text-lg font-semibold break-words">{itemsTitle(order.items)}</p>
          <p className="text-sm text-ink-3">
            {order.items.reduce((n, i) => n + i.quantity, 0) === 1
              ? '1 book'
              : `${order.items.reduce((n, i) => n + i.quantity, 0)} books`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {finished && buyable && (
            <button type="button" onClick={again} className={buttonVariants({ variant: 'dark', size: 'sm' })}>
              Buy again
            </button>
          )}
          <Link
            href={`/orders/${order.number}?t=${encodeURIComponent(order.token)}`}
            className={buttonVariants({ variant: finished ? 'outline' : 'dark', size: 'sm' })}
          >
            View details<span className="sr-only"> of order RP-{order.number}</span>
          </Link>
          {reviewable.length === 1 && (
            <Link
              href={writeReviewHref(reviewable[0]!.slug)}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Write a review<span className="sr-only"> of {reviewable[0]!.title}</span>
            </Link>
          )}
        </div>
        {reviewable.length > 1 && (
          // Several books: one link each, opened in place (no script needed).
          <details className="basis-full">
            <summary className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'cursor-pointer')}>
              Write a review
            </summary>
            <ul className="mt-2 flex flex-col gap-1 pl-3">
              {reviewable.map((b) => (
                <li key={b.slug}>
                  <Link
                    href={writeReviewHref(b.slug)}
                    className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:decoration-2"
                  >
                    {b.title}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        <p role="status" className="basis-full text-sm font-semibold text-ink-2 empty:hidden">
          {note}
        </p>
      </div>
    </article>
  );
}
