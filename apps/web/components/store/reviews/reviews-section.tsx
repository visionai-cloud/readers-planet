import type { WorkReviews } from '@rp/shared/reviews';
import Image from 'next/image';
import Link from 'next/link';
import pen from '@/assets/art/book/pen.webp';
import { buttonVariants } from '@/components/ui/button';
import { reviewCount, reviewsHref, writeReviewHref } from '@/lib/reviews';
import { cn } from '@/lib/utils';
import { ReviewShelf } from './review-shelf';
import { ReviewsSummary } from './reviews-summary';

/** How many reviews the book page shows; the rest are a link away. */
const SHOWN = 3;

/**
 * The book page's reviews (design: Product.dc.html): the stars from customers who bought the book, the newest few
 * hanging from a shelf, and the way to all of them and to writing one. Only real, published reviews: none yet says so.
 */
export function ReviewsSection({ slug, reviews }: { slug: string; reviews: WorkReviews }) {
  const { summary } = reviews;
  const write = (
    <Link href={writeReviewHref(slug)} className={buttonVariants({ variant: 'outline' })}>
      Write a review
    </Link>
  );
  if (summary.count === 0)
    return (
      <section
        id="reviews"
        aria-labelledby="reviews-title"
        className="grid scroll-mt-16 grid-cols-[104px_minmax(0,1fr)] items-start gap-4 lg:grid-cols-[130px_minmax(0,1fr)] lg:items-center lg:gap-[26px] xl:grid-cols-[190px_minmax(0,1fr)]"
      >
        <Image src={pen} alt="" unoptimized className="h-auto w-full" />
        <div>
          <h3 id="reviews-title" className="font-serif text-[22px] leading-tight font-[650]">
            No reviews here yet
          </h3>
          <p className="mt-[7px] mb-4 text-ink-3">
            Bought it from us? Tell other readers what you thought. Only customers who bought the book can review it.
          </p>
          {write}
        </div>
      </section>
    );
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="min-w-0 scroll-mt-16">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h3
          id="reviews-title"
          className="font-serif text-[23px] leading-tight font-[650] tracking-[-0.015em] lg:text-[28px]"
        >
          Reviews from our customers
        </h3>
        <div className="flex flex-col gap-1.5 sm:items-end">
          {write}
          <p className="text-[15px] text-ink-3">Only customers who bought the book can review it.</p>
        </div>
      </div>
      <div className="mt-5">
        <ReviewsSummary summary={summary} />
      </div>
      <div className="mt-8 lg:mt-9">
        <ReviewShelf one reviews={reviews.items.slice(0, SHOWN)} />
      </div>
      {summary.count > SHOWN && (
        <Link href={reviewsHref(slug)} className={cn(buttonVariants({ variant: 'outline' }), 'mt-7 bg-surface')}>
          Read all {reviewCount(summary.count)}
        </Link>
      )}
    </section>
  );
}
