import type { WorkReviews } from '@rp/shared/reviews';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { reviewCount, reviewsHref, writeReviewHref } from '@/lib/reviews';
import { cn } from '@/lib/utils';
import { ReviewCard } from './review-card';
import { ReviewsSummary } from './reviews-summary';

/** How many reviews the book page shows; the rest are a link away. */
const SHOWN = 3;

/**
 * The book page's reviews (design: Product.dc.html): the stars from customers who bought the book, the newest few, and
 * the way to all of them and to writing one. Only real, published reviews: none yet says so.
 */
export function ReviewsSection({ slug, reviews }: { slug: string; reviews: WorkReviews }) {
  const { summary } = reviews;
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-16 border-t border-line pt-7 lg:pt-10">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h2 id="reviews-title" className="font-serif text-xl font-semibold lg:text-[28px]">
          Reviews
        </h2>
        <div className="flex flex-col gap-1 sm:items-end">
          <Link
            href={writeReviewHref(slug)}
            className={cn(buttonVariants({ variant: 'outline' }), 'self-start sm:self-end')}
          >
            Write a review
          </Link>
          <p className="text-[13px] text-ink-3">Only customers who bought the book can review it.</p>
        </div>
      </div>
      {summary.count === 0 ? (
        <p className="mt-2 text-[15px] text-ink-2">No reviews yet. Bought it? Tell other readers what you thought.</p>
      ) : (
        <>
          <div className="mt-5">
            <ReviewsSummary summary={summary} />
          </div>
          <div className="mt-6 max-w-3xl">
            {reviews.items.slice(0, SHOWN).map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
          {summary.count > SHOWN && (
            <Link
              href={reviewsHref(slug)}
              className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:decoration-2"
            >
              Read all {reviewCount(summary.count)}
            </Link>
          )}
        </>
      )}
    </section>
  );
}
