import { SLUG_PATTERN } from '@rp/shared/catalog';
import { REVIEW_SORTS, type ReviewSort } from '@rp/shared/reviews';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { ReviewCard } from '@/components/store/reviews/review-card';
import { ReviewsSummary } from '@/components/store/reviews/reviews-summary';
import { buttonVariants } from '@/components/ui/button';
import { getWork, getWorkReviews, orNotFound } from '@/lib/api';
import type { SearchParams } from '@/lib/listing';
import { parseReviewsQuery, reviewCount, reviewsHref, writeReviewHref } from '@/lib/reviews';
import { bookHref } from '@/lib/routes';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

const SORTS: Record<ReviewSort, string> = {
  newest: 'Newest',
  highest: 'Highest rating first',
  lowest: 'Lowest rating first',
};

/** The book and one page of its reviews. 404 for an unknown book; an old address goes to the new one. */
async function load({ params, searchParams }: Props) {
  const { slug } = await params;
  if (slug.length > 200 || !SLUG_PATTERN.test(slug)) notFound();
  const q = parseReviewsQuery(await searchParams);
  const reviews = getWorkReviews(slug, q.sort, q.page);
  reviews.catch(() => {});
  // The book first: at an old address it redirects there, before the reviews' own 404 for that address can show.
  const work = await orNotFound(getWork(slug), (now) => reviewsHref(now, q));
  return { slug, q, work, reviews: await orNotFound(reviews) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { work } = await load(props);
  // The book's page is the one for search engines; this one only lists its reviews at length.
  return { title: `Reviews of ${work.title}`, robots: { index: false, follow: true } };
}

/** Every published review of a book, sorted as asked, 10 a page (design: Product.dc.html's Read all reviews). */
export default async function BookReviewsPage(props: Props) {
  const { slug, q, work, reviews } = await load(props);
  const { summary } = reviews;
  const trail = [
    { name: 'Home', path: '/' },
    { name: work.title, path: bookHref(slug) },
    { name: 'Reviews', path: reviewsHref(slug) },
  ];
  return (
    <>
      <BackBar title="Reviews" backHref={bookHref(slug)} backLabel={work.title} />
      <div className="mx-auto max-w-[1280px] px-4 pt-4 pb-10 lg:px-8 lg:pt-6">
        <Breadcrumbs trail={trail} phoneTrail={[]} />
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-serif text-[28px] leading-tight font-bold text-balance break-words lg:text-[40px]">
            Reviews of {work.title}
          </h1>
          <Link href={writeReviewHref(slug)} className={buttonVariants({ variant: 'outline' })}>
            Write a review
          </Link>
        </div>
        {summary.count === 0 ? (
          <p className="mt-4 text-ink-2">No reviews yet. Bought it? Tell other readers what you thought.</p>
        ) : (
          <>
            <div className="mt-6">
              <ReviewsSummary summary={summary} />
            </div>
            <nav aria-label="Sort reviews" className="mt-8 flex flex-wrap gap-2">
              {REVIEW_SORTS.map((sort) => (
                <Link
                  key={sort}
                  href={reviewsHref(slug, { sort })}
                  aria-current={q.sort === sort ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold lg:min-h-9',
                    q.sort === sort ? 'border-ink bg-ink text-paper' : 'border-input bg-surface hover:bg-soft',
                  )}
                >
                  {SORTS[sort]}
                </Link>
              ))}
            </nav>
            <p className="mt-4 text-sm text-ink-3">{reviewCount(summary.count)}, all editions</p>
            <div className="mt-4 max-w-3xl">
              {reviews.items.map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
            </div>
            {reviews.pageCount > 1 && (
              <nav aria-label="Pages" className="mt-6 flex flex-wrap items-center gap-3">
                {reviews.page > 1 && (
                  <Link
                    href={reviewsHref(slug, { sort: q.sort, page: reviews.page - 1 })}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Previous
                  </Link>
                )}
                <span className="text-sm text-ink-2">
                  Page {reviews.page} of {reviews.pageCount}
                </span>
                {reviews.page < reviews.pageCount && (
                  <Link
                    href={reviewsHref(slug, { sort: q.sort, page: reviews.page + 1 })}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Next
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
      </div>
    </>
  );
}
