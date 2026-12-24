import type { ReviewSummary } from '@rp/shared/reviews';
import { Fragment } from 'react';
import { reviewCount, starShares, starText } from '@/lib/reviews';

/** A book's stars from its published reviews (design: Product.dc.html): the average, and a bar for each number. */
export function ReviewsSummary({ summary }: { summary: ReviewSummary }) {
  const shares = starShares(summary);
  const average = summary.average ?? 0;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-10">
      <div className="flex items-center gap-3">
        <span className="text-4xl font-extrabold tabular-nums lg:text-5xl">{average.toFixed(1)}</span>
        <span className="flex flex-col">
          <span aria-hidden className="text-lg tracking-[1px] text-star">
            {starText(Math.round(average))}
          </span>
          <span className="sr-only">An average of {average.toFixed(1)} out of 5 stars.</span>
          <span className="text-[13px] text-ink-3">{reviewCount(summary.count)}, all editions</span>
        </span>
      </div>
      <dl className="grid w-full max-w-xs grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 text-[13px]">
        {[5, 4, 3, 2, 1].map((stars, i) => (
          <Fragment key={stars}>
            <dt className="whitespace-nowrap">{stars === 1 ? '1 star' : `${stars} stars`}</dt>
            <dd aria-hidden className="h-2 overflow-hidden rounded-full bg-soft">
              <span className="block h-full rounded-full bg-star" style={{ width: `${shares[i]}%` }} />
            </dd>
            <dd className="text-right text-ink-3 tabular-nums">{summary.stars[i]}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}
