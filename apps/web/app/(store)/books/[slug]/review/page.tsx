import { SLUG_PATTERN } from '@rp/shared/catalog';
import { reviewerName, type ReviewEligibility, type ReviewStatus } from '@rp/shared/reviews';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { BookCover } from '@/components/store/book-cover';
import { ReviewForm } from '@/components/store/reviews/review-form';
import { StandingBook } from '@/components/store/standing-book';
import { buttonVariants } from '@/components/ui/button';
import { getWork, optional, orNotFound } from '@/lib/api';
import { accountGet, customerFor } from '@/lib/account-server';
import { pickEdition } from '@/lib/book';
import { writeReviewHref } from '@/lib/reviews';
import { ACCOUNT_HREF, bookHref } from '@/lib/routes';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Write a review', robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string }> };

/** Where their review stands, above the form to change it. */
const STATUS: Record<ReviewStatus, string> = {
  PENDING: 'Your review is waiting to be checked. You can still change it.',
  PUBLISHED: 'Your review is on the book’s page. A change goes back to be checked before it shows.',
  REJECTED: 'Your review wasn’t published. You can change it and send it again.',
};

/**
 * Writing (or changing) a review of a book, for a customer it reached (design: Product.dc.html's Write a review). Not
 * signed in: to sign-in and back. Not bought, or not delivered yet: says so.
 */
export default async function WriteReviewPage({ params }: Props) {
  const { slug } = await params;
  if (slug.length > 200 || !SLUG_PATTERN.test(slug)) notFound();
  const here = writeReviewHref(slug);
  const customer = await customerFor(here);
  const [{ work, problem, review }, book] = await Promise.all([
    orNotFound(accountGet<ReviewEligibility>(`/reviews/${encodeURIComponent(slug)}`, here)),
    optional(getWork(slug), 'the book’s cover'),
  ]);
  const edition = book && pickEdition(book, undefined);
  return (
    <>
      <BackBar title="Write a review" backHref={bookHref(work.slug)} backLabel={work.title} />
      <div className="mx-auto max-w-[1180px] px-4 pt-6 pb-14 lg:px-8 lg:pt-8 lg:pb-20">
        <h1 className="font-serif text-[33px] leading-[1.05] font-[650] tracking-[-0.022em] text-balance break-words lg:text-[50px]">
          Review {work.title}
        </h1>
        {problem && (
          <div className="mt-6 max-w-2xl rounded-3xl bg-soft p-6 lg:p-8">
            <p className="text-lg">
              {problem === 'NOT_BOUGHT'
                ? 'Only customers who bought this book can review it.'
                : 'You can review it once your order reaches you.'}
            </p>
            <Link
              href={problem === 'NOT_BOUGHT' ? bookHref(work.slug) : ACCOUNT_HREF}
              className={cn(buttonVariants({ variant: 'outline' }), 'mt-5 bg-surface')}
            >
              {problem === 'NOT_BOUGHT' ? 'Back to the book' : 'See your orders'}
            </Link>
          </div>
        )}
        {!problem && (
          <>
            {review && (
              <p className="mt-5 max-w-2xl rounded-2xl bg-soft px-5 py-4 text-[17px]">{STATUS[review.status]}</p>
            )}
            <div className="mt-8 lg:mt-10">
              <ReviewForm slug={work.slug} title={work.title} review={review} name={reviewerName(customer.name)}>
                <div className="on-board relative [--shelf-pad:0px]">
                  <div className="mx-auto w-[128px] lg:w-[148px]">
                    <StandingBook languageCode={edition?.languageCode ?? 'en'}>
                      <BookCover
                        slug={work.slug}
                        title={work.title}
                        titleUr={book?.titleUr ?? null}
                        coverPath={edition?.coverPath ?? null}
                        sizes="148px"
                      />
                    </StandingBook>
                  </div>
                </div>
              </ReviewForm>
            </div>
          </>
        )}
      </div>
    </>
  );
}
