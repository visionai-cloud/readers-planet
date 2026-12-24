import { SLUG_PATTERN } from '@rp/shared/catalog';
import type { ReviewEligibility, ReviewStatus } from '@rp/shared/reviews';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { ReviewForm } from '@/components/store/reviews/review-form';
import { buttonVariants } from '@/components/ui/button';
import { orNotFound } from '@/lib/api';
import { accountGet, customerFor } from '@/lib/account-server';
import { writeReviewHref } from '@/lib/reviews';
import { ACCOUNT_HREF, bookHref } from '@/lib/routes';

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
  await customerFor(here);
  const { work, problem, review } = await orNotFound(
    accountGet<ReviewEligibility>(`/reviews/${encodeURIComponent(slug)}`, here),
  );
  return (
    <>
      <BackBar title="Write a review" backHref={bookHref(work.slug)} backLabel={work.title} />
      <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-5 pb-12 lg:px-8 lg:pt-8">
        <h1 className="font-serif text-[28px] leading-tight font-bold text-balance break-words lg:text-[40px]">
          Review {work.title}
        </h1>
        {problem === 'NOT_BOUGHT' && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-ink-2">Only customers who bought this book can review it.</p>
            <Link href={bookHref(work.slug)} className={buttonVariants({ variant: 'outline' })}>
              Back to the book
            </Link>
          </div>
        )}
        {problem === 'NOT_DELIVERED' && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-ink-2">You can review it once your order reaches you.</p>
            <Link href={ACCOUNT_HREF} className={buttonVariants({ variant: 'outline' })}>
              See your orders
            </Link>
          </div>
        )}
        {!problem && (
          <>
            {review && <p className="max-w-2xl rounded-lg bg-soft px-4 py-3 text-[15px]">{STATUS[review.status]}</p>}
            <ReviewForm slug={work.slug} title={work.title} review={review} />
          </>
        )}
      </div>
    </>
  );
}
