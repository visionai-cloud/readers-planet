import { REVIEW_VIEWS, type AdminReviewList, type ReviewView } from '@rp/shared/reviews';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AdminReviewCard } from '@/components/admin/reviews/review-card';
import { buttonVariants } from '@/components/ui/button';
import { adminReviewsApiPath, adminReviewsHref, parseAdminReviewsQuery } from '@/lib/admin-reviews';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Reviews' };

const VIEWS: Record<ReviewView, { label: string; empty: string }> = {
  pending: { label: 'To check', empty: 'Nothing to check: every review has been seen.' },
  low: { label: 'Low ratings without a reply', empty: 'Every low rating has a reply.' },
  published: { label: 'Published', empty: 'No reviews published yet.' },
  rejected: { label: 'Not published', empty: 'No reviews kept off the store.' },
};

/**
 * Customers' reviews (design: admin reviews.html): the ones waiting to be checked (the longest waiting first), low
 * ratings without a reply, the published and the rest. Only customers who received the book can write one.
 */
export default async function ReviewsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const q = parseAdminReviewsQuery(await searchParams);
  const list = await adminGet<AdminReviewList>(adminReviewsApiPath(q));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold text-balance">Reviews</h1>
        <p className="text-ink-2">
          Only customers who bought a book, and received it, can review it. Each review shows on the store once you
          publish it, with their first name and city. Reply to low ratings: shoppers read those first.
        </p>
      </div>
      <nav aria-label="Lists" className="flex flex-wrap gap-2">
        {REVIEW_VIEWS.map((view) => (
          <Link
            key={view}
            href={adminReviewsHref({ view, page: 1 })}
            aria-current={q.view === view ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold',
              q.view === view ? 'border-ink bg-ink text-paper' : 'border-input bg-surface hover:bg-soft',
            )}
          >
            {VIEWS[view].label}
            <span className={cn('font-medium tabular-nums', q.view === view ? 'text-paper/80' : 'text-ink-3')}>
              {list.counts[view]}
            </span>
          </Link>
        ))}
      </nav>
      {list.items.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 font-semibold">{VIEWS[q.view].empty}</p>
      ) : (
        <ul className="flex max-w-4xl flex-col gap-4">
          {list.items.map((r) => (
            <li key={r.id}>
              <AdminReviewCard review={r} />
            </li>
          ))}
        </ul>
      )}
      {list.pageCount > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-3">
          {list.page > 1 && (
            <Link
              href={adminReviewsHref({ ...q, page: list.page - 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Previous
            </Link>
          )}
          <span className="text-sm text-ink-2">
            Page {list.page} of {list.pageCount}
          </span>
          {list.page < list.pageCount && (
            <Link
              href={adminReviewsHref({ ...q, page: list.page + 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
