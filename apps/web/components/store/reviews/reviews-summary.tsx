import type { ReviewSummary } from '@rp/shared/reviews';
import { Fragment } from 'react';
import { reviewCount, starShares } from '@/lib/reviews';
import { Stars } from './stars';

/** A book's stars from its published reviews: the average, and for each number of stars a book lying as long as its share. */
export function ReviewsSummary({ summary }: { summary: ReviewSummary }) {
  const shares = starShares(summary);
  const average = summary.average ?? 0;
  return (
    <div className="flex flex-col gap-x-12 gap-y-5 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <span className="font-serif text-[60px] leading-none font-[650] tracking-[-0.02em] tabular-nums">
          {average.toFixed(1)}
        </span>
        <span className="flex flex-col gap-1.5">
          <Stars rating={average} />
          <span className="sr-only">An average of {average.toFixed(1)} out of 5 stars.</span>
          <span className="text-ink-3">{reviewCount(summary.count)}, all editions</span>
        </span>
      </div>
      <dl className="grid w-full max-w-sm grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[15px]">
        {[5, 4, 3, 2, 1].map((stars, i) => (
          <Fragment key={stars}>
            <dt className="whitespace-nowrap">{stars === 1 ? '1 star' : `${stars} stars`}</dt>
            <dd aria-hidden className="border-b-2 border-shelf">
              {shares[i]! > 0 && (
                <span
                  className="block h-3.5 min-w-3 rounded-[3px] bg-brand bg-[linear-gradient(90deg,transparent_6px,var(--color-brand-light)_6px_8px,transparent_8px),linear-gradient(270deg,transparent_6px,var(--color-brand-light)_6px_8px,transparent_8px)]"
                  style={{ width: `${shares[i]}%` }}
                />
              )}
              {shares[i] === 0 && <span className="block h-3.5" />}
            </dd>
            <dd className="min-w-5 text-right text-ink-3 tabular-nums">{summary.stars[i]}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}
