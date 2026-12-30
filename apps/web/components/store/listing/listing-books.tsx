import type { WorkListResponse } from '@rp/shared/catalog';
import Link from 'next/link';
import { BookCard } from '@/components/store/book-card';
import { LinkPending } from '@/components/store/link-pending';
import { buttonVariants } from '@/components/ui/button';
import { hasFilters, listingHref, PAGE_SIZE, shownSoFar, withoutFilters, type Listing } from '@/lib/listing';
import { cn } from '@/lib/utils';
import { ListingResults } from './listing-pending';
import { Pagination } from './pagination';

const count = new Intl.NumberFormat('en');
/** The gaps on an empty shelf: books that aren't there, width and height. */
const GHOSTS = [
  [56, 132],
  [44, 112],
  [66, 146],
  [50, 120],
  [62, 140],
];

/** What an empty listing says when no filter is set (filters have their own message). */
export interface ListingEmpty {
  title: string;
  description: string;
  action: { label: string; href: string };
}

/**
 * A listing's books: the cards, or what an empty list says; then on phones "Show more books" (with how far through
 * the list), and on desktop the page links. Inside ListingPendingProvider, so the cards fade while a filter loads.
 */
export function ListingBooks({
  basePath,
  listing,
  data,
  empty,
}: {
  basePath: string;
  listing: Listing;
  data: WorkListResponse;
  empty: ListingEmpty;
}) {
  const total = data.total ?? 0;
  const clearHref = listingHref(basePath, withoutFilters(listing));
  const first = (listing.page - 1) * PAGE_SIZE + 1;
  const last = first + data.items.length - 1;
  // Phones: how far through the list, and the link that shows the next page under this one.
  const progress = shownSoFar(listing, last, total);
  return (
    <ListingResults>
      {data.items.length > 0 ? (
        <ul className="-mx-1.5 grid grid-cols-2 gap-y-9 [--shelf-pad:10px] sm:grid-cols-3 lg:mx-0 lg:gap-y-11 lg:[--shelf-pad:15px] xl:grid-cols-4">
          {data.items.map((book, i) => (
            // Each card's place in the list (#book-25), so Show more can land on the first new one.
            <li key={book.slug} id={`book-${first + i}`} className="min-w-0 scroll-mt-[136px] px-(--shelf-pad)">
              {/* The first row on a phone (two covers) is in the first screen: load those at once. */}
              <BookCard book={book} eager={i < 2} onBoard />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center pb-5 text-center">
          <div aria-hidden className="flex w-full items-end justify-center gap-2.5 sm:gap-3">
            {GHOSTS.map(([width, height]) => (
              <span
                key={height}
                style={{ width, height }}
                className="rounded-t-[3px] border-2 border-b-0 border-dashed border-brand/75"
              />
            ))}
          </div>
          <div aria-hidden className="board w-full" />
          <h3 className="mt-7 font-serif text-[25px] leading-tight font-[650] text-balance lg:text-[28px]">
            {hasFilters(listing) ? 'No books match these filters' : empty.title}
          </h3>
          <p className="mt-2 mb-5 text-ink-3">
            {hasFilters(listing) ? 'Remove a filter to see more books.' : empty.description}
          </p>
          <Link
            href={hasFilters(listing) ? clearHref : empty.action.href}
            className={buttonVariants({ variant: 'outline' })}
          >
            {hasFilters(listing) ? 'Clear filters' : empty.action.label}
          </Link>
        </div>
      )}

      {total > 0 && (progress.more || (data.pageCount ?? 1) > 1) && (
        <div className="mt-10 flex flex-col items-center gap-3 lg:hidden">
          <p aria-live="polite" className="text-sm text-ink-3 tabular-nums">
            Showing {count.format(progress.shown)} of {count.format(total)}
          </p>
          <div aria-hidden className="h-1.5 w-40 overflow-hidden rounded-full bg-rose">
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${Math.min(100, (progress.shown / total) * 100)}%` }}
            />
          </div>
          {progress.more ? (
            <Link
              // On the first new book: kept in place in the browser, and landed on after a plain page load
              // (before the page's script runs, or without it).
              href={`${listingHref(basePath, { ...listing, page: 1, upto: progress.next })}#book-${progress.shown + 1}`}
              scroll={false}
              className={cn(buttonVariants({ variant: 'outline' }), 'relative mt-1 w-full')}
            >
              Show more books
              <LinkPending />
            </Link>
          ) : (
            // Past the last Show more, numbered pages go on; nothing when Show more has shown every book.
            (data.pageCount ?? 1) > 1 &&
            !(listing.upto && progress.shown >= total) && (
              <Pagination basePath={basePath} listing={listing} pageCount={data.pageCount ?? 1} />
            )
          )}
        </div>
      )}
      {(data.pageCount ?? 1) > 1 && (
        <div className="mt-11 hidden flex-wrap items-center justify-between gap-4 border-t border-line pt-[22px] lg:flex">
          <p className="text-sm text-ink-3 tabular-nums">
            Showing {count.format(first)}–{count.format(last)} of {count.format(total)}
          </p>
          <Pagination basePath={basePath} listing={listing} pageCount={data.pageCount ?? 1} />
        </div>
      )}
    </ListingResults>
  );
}
