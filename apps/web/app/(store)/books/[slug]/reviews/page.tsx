import { SLUG_PATTERN } from '@rp/shared/catalog';
import { REVIEW_SORTS, type ReviewSort } from '@rp/shared/reviews';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { BookCover } from '@/components/store/book-cover';
import { ReviewShelf } from '@/components/store/reviews/review-shelf';
import { ReviewsSummary } from '@/components/store/reviews/reviews-summary';
import { StandingBook } from '@/components/store/standing-book';
import { buttonVariants } from '@/components/ui/button';
import { getWork, getWorkReviews, orNotFound } from '@/lib/api';
import { pickEdition } from '@/lib/book';
import type { SearchParams } from '@/lib/listing';
import { parseReviewsQuery, reviewsHref, writeReviewHref } from '@/lib/reviews';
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

/** Every published review of a book, hanging from shelves, sorted as asked, 10 a page (design: Product.dc.html's Read all reviews). */
export default async function BookReviewsPage(props: Props) {
  const { slug, q, work, reviews } = await load(props);
  const { summary } = reviews;
  const edition = pickEdition(work, undefined);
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
        <div className="mt-3 grid grid-cols-[104px_minmax(0,1fr)] items-center gap-x-5 gap-y-7 lg:mt-5 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-x-12">
          <div className="[--shelf-pad:8px] lg:[--shelf-pad:16px]">
            <div className="group on-board relative">
              <Link href={bookHref(slug)} tabIndex={-1} aria-hidden className="block">
                <StandingBook languageCode={edition.languageCode}>
                  <BookCover
                    slug={slug}
                    title={work.title}
                    titleUr={work.titleUr}
                    coverPath={edition.coverPath}
                    sizes="(min-width: 1024px) 180px, 98px"
                    eager
                  />
                </StandingBook>
              </Link>
            </div>
          </div>
          <div className="min-w-0">
            <h1 className="font-serif text-[31px] leading-[1.06] font-[650] tracking-[-0.022em] text-balance break-words lg:text-[50px]">
              Reviews of {work.title}
            </h1>
            {summary.count === 0 && (
              <p className="mt-3 text-[17px] text-ink-3">
                No reviews yet. Bought it? Tell other readers what you thought.
              </p>
            )}
            <Link
              href={writeReviewHref(slug)}
              className={cn(buttonVariants({ variant: 'outline' }), 'mt-4 max-lg:hidden')}
            >
              Write a review
            </Link>
          </div>
        </div>
        <Link
          href={writeReviewHref(slug)}
          className={cn(buttonVariants({ variant: 'outline' }), 'mt-6 w-full lg:hidden')}
        >
          Write a review
        </Link>
        {summary.count > 0 && (
          <>
            <div className="mt-9 lg:mt-11">
              <ReviewsSummary summary={summary} />
            </div>
            <nav aria-label="Sort reviews" className="mt-9 flex flex-wrap gap-2 lg:mt-11">
              {REVIEW_SORTS.map((sort) => (
                <Link
                  key={sort}
                  href={reviewsHref(slug, { sort })}
                  aria-current={q.sort === sort ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold',
                    q.sort === sort
                      ? 'border-brand bg-brand text-surface'
                      : 'border-line-strong/50 bg-soft hover:border-line-strong',
                  )}
                >
                  {SORTS[sort]}
                </Link>
              ))}
            </nav>
            <div className="mt-7 lg:mt-8">
              <ReviewShelf reviews={reviews.items} />
            </div>
            {reviews.pageCount > 1 && (
              <nav aria-label="Pages" className="mt-12 flex flex-wrap items-center gap-3">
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
