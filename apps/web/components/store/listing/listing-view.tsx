import type { WorkListResponse } from '@rp/shared/catalog';
import { ChevronLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { hasBackBar } from '@/lib/chrome';
import { AUTHORS_HREF } from '@/lib/routes';
import Link from 'next/link';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import { cn } from '@/lib/utils';
import { BookCard } from '@/components/store/book-card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { buttonVariants } from '@/components/ui/button';
import { LinkPending } from '@/components/store/link-pending';
import {
  filterCount,
  hasFilters,
  listingHref,
  type QuickFilter,
  PAGE_SIZE,
  shownSoFar,
  withoutFilters,
  type Listing,
} from '@/lib/listing';
import { AppliedFilters } from './applied-filters';
import { Breadcrumbs } from './breadcrumbs';
import { FilterFields } from './filter-fields';
import { FilterSheet } from './filter-sheet';
import { ListingForm } from './listing-form';
import { ListingPendingProvider, ListingResults } from './listing-pending';
import { Pagination } from './pagination';
import { SortForm } from './sort-form';

const count = new Intl.NumberFormat('en');
/** Decorative book spines for the shelf tiles, in the covers' own palette. */
const SPINES = ['#1f3a5f', '#e9c46a', '#2e5e4e', '#c8553d', '#3d2c4e', '#d4a373', '#264653', '#8c2f39'];
const books = (n: number) => `${count.format(n)} ${n === 1 ? 'book' : 'books'}`;

/** Links to narrower listings: a category's subcategories, or the top categories on All books. */
export interface ListingNav {
  up?: { name: string; href: string };
  items: { name: string; nameUr?: string | null; href: string; count: number }[];
}

interface ListingViewProps {
  /** The listing's path, without a query. */
  basePath: string;
  title: string;
  titleUr?: string | null;
  trail: { name: string; path: string }[];
  listing: Listing;
  data: WorkListResponse;
  nav: ListingNav;
  /** Shown under the title: an author's bio and series. */
  intro?: ReactNode;
  /** Drawn beside the title, before it (an author's initials). */
  badge?: ReactNode;
  /** The breadcrumb on phones, when it differs (an author page: none, its back bar says where it leads). */
  phoneTrail?: { name: string; path: string }[];
  /** What a WhatsApp question from this listing is about ("I'm looking for a book in Fiction"). */
  topic?: string;
  /** What an empty listing says when no filter is set (filters have their own message). */
  empty?: { title: string; description: string; action: { label: string; href: string } };
  /** Phones: the last chip after the narrower categories, to all of them (a category's department on All categories). */
  seeAllHref?: string;
  /** Under the title instead of the listing's count: an author's books and editions in all (the count shown is still
   * announced to screen readers). */
  summary?: string;
  /** Chips that filter the list in one tap, under an "All books" heading (an author's languages and In stock). */
  quickFilters?: QuickFilter[];
}

const DEFAULT_EMPTY = {
  title: 'No books here yet',
  description: 'Browse all books instead.',
  action: { label: 'All books', href: '/books' },
};

/**
 * A page of books with filters: breadcrumb and title, narrower categories, filters (a sheet on phones, a sidebar on
 * desktop), sort, results and page links. Everything is in the URL and rendered on the server.
 */
export function ListingView({
  basePath,
  title,
  titleUr,
  trail,
  listing,
  data,
  nav,
  intro,
  badge,
  phoneTrail,
  topic,
  empty = DEFAULT_EMPTY,
  seeAllHref,
  summary,
  quickFilters = [],
}: ListingViewProps) {
  const total = data.total ?? 0;
  const formKey = listingHref(basePath, listing);
  const clearHref = listingHref(basePath, withoutFilters(listing));
  const activeCount = filterCount(listing);
  const first = (listing.page - 1) * PAGE_SIZE + 1;
  const last = first + data.items.length - 1;
  // Phones: how far through the list, and the link that shows the next page under this one.
  const progress = shownSoFar(listing, last, total);

  return (
    <ListingPendingProvider>
      {topic && <WhatsAppTopic topic={topic} />}
      <div className="mx-auto max-w-[1280px] px-4 pt-3 pb-4 lg:px-8 lg:pt-6">
        <Breadcrumbs trail={trail} phoneTrail={phoneTrail} />
        <div className={cn('flex items-center gap-4 pt-1', badge && 'max-lg:pt-4')}>
          {badge}
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-0.5">
            <h1 className="font-serif text-[28px] leading-tight font-bold tracking-tight lg:text-[40px]">{title}</h1>
            {titleUr && (
              <span lang="ur" dir="rtl" className="font-urdu text-xl text-ink-3 lg:text-2xl">
                {titleUr}
              </span>
            )}
            <p
              aria-live={summary ? undefined : 'polite'}
              className={cn('text-[15px] text-ink-3', badge && 'max-lg:basis-full')}
            >
              {summary ?? books(total)}
            </p>
            {/* With a summary (an author's totals), the count of books shown is still announced as filters change. */}
            {summary && (
              <p aria-live="polite" className="sr-only">
                {books(total)} shown
              </p>
            )}
          </div>
        </div>

        {intro}

        {nav.items.length > 0 && (
          <nav aria-label="Shelves in this category" className="mt-5 hidden lg:block">
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2.5">
              {nav.items.map((c, i) => (
                <li key={c.href}>
                  <Link
                    href={c.href}
                    className="relative flex min-h-[72px] items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 hover:border-ink"
                  >
                    <span
                      aria-hidden
                      className="h-12 w-8 shrink-0 rounded-[2px_4px_4px_2px] shadow-[inset_3px_0_0_rgba(0,0,0,0.16)]"
                      style={{ background: SPINES[i % SPINES.length] }}
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm leading-tight font-bold">{c.name}</span>
                      <span className="text-xs text-ink-3">{books(c.count)}</span>
                    </span>
                    <LinkPending />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {nav.items.length > 0 && (
          <nav aria-label="Narrow by category" className="-mx-4 mt-3 lg:hidden">
            <ul className="relative flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {nav.items.map((c) => (
                <li key={c.href} className="shrink-0">
                  <Link
                    href={c.href}
                    className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-input bg-surface px-3.5 text-sm font-semibold whitespace-nowrap hover:bg-soft"
                  >
                    {c.name}
                    <span className="font-medium text-ink-3">{count.format(c.count)}</span>
                    <LinkPending />
                  </Link>
                </li>
              ))}
              {seeAllHref && (
                <li className="shrink-0">
                  <Link
                    href={seeAllHref}
                    className="relative inline-flex min-h-11 items-center rounded-full border border-input bg-surface px-3.5 text-sm font-semibold whitespace-nowrap underline underline-offset-2 hover:bg-soft"
                  >
                    See all
                    <LinkPending />
                  </Link>
                </li>
              )}
            </ul>
          </nav>
        )}

        {quickFilters.length > 0 && (
          <div className="mt-7 flex flex-col gap-2.5">
            <h2 className="font-serif text-[22px] leading-tight font-bold">All books</h2>
            <nav aria-label="Quick filters" className="-mx-4 lg:mx-0">
              <ul className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:flex-wrap lg:px-0 [&::-webkit-scrollbar]:hidden">
                {quickFilters.map((c) => (
                  <li key={c.label} className="shrink-0">
                    <Link
                      href={c.href}
                      aria-current={c.current ? 'page' : undefined}
                      className={cn(
                        'relative inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap lg:min-h-9',
                        c.current ? 'border-ink bg-ink text-paper' : 'border-input bg-surface hover:bg-soft',
                      )}
                    >
                      {c.label}{' '}
                      <span className={cn('font-medium', c.current ? 'text-paper/80' : 'text-ink-3')}>
                        {count.format(c.count)}
                      </span>
                      <LinkPending />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        )}

        {/* Phones: Filter and Sort stay in reach under the header (121 px tall at every phone width) while the list
            scrolls (design: m-category.html). */}
        <div
          className={cn(
            'sticky z-10 -mx-4 mt-4 flex gap-2.5 border-b border-line bg-paper px-4 py-2.5 lg:hidden',
            // Right under the phone's header (121 px), or the shorter back bar on pages that have one (57 px).
            hasBackBar(basePath) ? 'top-[57px]' : 'top-[121px]',
          )}
        >
          {data.facets && (
            <FilterSheet
              action={basePath}
              formKey={formKey}
              activeCount={activeCount}
              total={total}
              clearHref={clearHref}
            >
              <FilterFields
                basePath={basePath}
                authors={!basePath.startsWith(`${AUTHORS_HREF}/`)}
                listing={listing}
                facets={data.facets}
                idPrefix="sheet"
              />
            </FilterSheet>
          )}
          <SortForm action={basePath} listing={listing} id="sort-phone" prefixed />
        </div>
        <div className="mt-3 lg:hidden">
          <AppliedFilters basePath={basePath} listing={listing} facets={data.facets} />
        </div>
        {data.facets && (
          // Without JavaScript the filter sheet can't open: phones get the filters as a plain form instead.
          <noscript>
            <style>{'[data-js-only] { display: none !important; }'}</style>
            <form action={basePath} method="get" className="mt-4 border-y border-line lg:hidden">
              <FilterFields
                basePath={basePath}
                authors={!basePath.startsWith(`${AUTHORS_HREF}/`)}
                listing={listing}
                facets={data.facets}
                idPrefix="noscript"
              />
            </form>
          </noscript>
        )}

        <div className="mt-6 flex items-start gap-10">
          <aside aria-label="Filters" className="hidden w-[260px] shrink-0 lg:block">
            <div className="flex items-baseline justify-between border-b border-line pb-2.5">
              <h2 className="text-lg font-bold">Filter</h2>
              {hasFilters(listing) && (
                <Link href={clearHref} scroll={false} className="text-sm font-semibold underline underline-offset-2">
                  Clear all
                </Link>
              )}
            </div>
            {(nav.up || nav.items.length > 0) && (
              <nav aria-label="Categories in this listing" className="flex flex-col border-b border-line py-4">
                <h3 className="pb-1.5 text-[15px] font-bold">Category</h3>
                {nav.up && (
                  <Link
                    href={nav.up.href}
                    className="relative inline-flex min-h-9 items-center gap-1 text-sm text-ink-3 hover:underline"
                  >
                    <ChevronLeftIcon aria-hidden className="size-4" />
                    {nav.up.name}
                    <LinkPending />
                  </Link>
                )}
                {nav.items.map((c) => (
                  <Link
                    key={c.href}
                    href={c.href}
                    className="relative flex min-h-9 items-center justify-between gap-3 text-sm hover:underline"
                  >
                    <span className="min-w-0">{c.name}</span>
                    <span className="text-[13px] text-ink-3 tabular-nums">{count.format(c.count)}</span>
                    <LinkPending />
                  </Link>
                ))}
              </nav>
            )}
            {data.facets && (
              <ListingForm stateKey={formKey} action={basePath}>
                <FilterFields
                  basePath={basePath}
                  authors={!basePath.startsWith(`${AUTHORS_HREF}/`)}
                  listing={listing}
                  facets={data.facets}
                  idPrefix="sidebar"
                />
              </ListingForm>
            )}
          </aside>

          <section aria-labelledby="results-heading" className="min-w-0 flex-1">
            <h2 id="results-heading" className="sr-only">
              Books
            </h2>
            <div className="mb-6 hidden flex-wrap items-center justify-between gap-3 lg:flex">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[15px] font-semibold">{count.format(total)} results</span>
                <AppliedFilters basePath={basePath} listing={listing} facets={data.facets} />
              </div>
              <SortForm action={basePath} listing={listing} id="sort-desktop" />
            </div>

            <ListingResults>
              {data.items.length > 0 ? (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] lg:gap-x-6 lg:gap-y-9">
                  {data.items.map((book, i) => (
                    // Each card's place in the list (#book-25), so Show more can land on the first new one.
                    <li key={book.slug} id={`book-${first + i}`} className="min-w-0 scroll-mt-[190px]">
                      {/* The first row on a phone (two covers) is in the first screen: load those at once. */}
                      <BookCard book={book} eager={i < 2} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty className="border border-line bg-surface py-12">
                  <EmptyHeader>
                    <EmptyTitle className="text-lg font-bold">
                      {hasFilters(listing) ? 'No books match these filters' : empty.title}
                    </EmptyTitle>
                    <EmptyDescription>
                      {hasFilters(listing) ? 'Remove a filter to see more books.' : empty.description}
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Link
                      href={hasFilters(listing) ? clearHref : empty.action.href}
                      className={buttonVariants({ variant: 'outline' })}
                    >
                      {hasFilters(listing) ? 'Clear filters' : empty.action.label}
                    </Link>
                  </EmptyContent>
                </Empty>
              )}

              {total > 0 && (progress.more || (data.pageCount ?? 1) > 1) && (
                <div className="mt-10 flex flex-col items-center gap-3 lg:hidden">
                  <p aria-live="polite" className="text-sm text-ink-3 tabular-nums">
                    Showing {count.format(progress.shown)} of {count.format(total)}
                  </p>
                  <div aria-hidden className="h-1.5 w-40 overflow-hidden rounded-full bg-soft">
                    <div
                      className="h-full rounded-full bg-ink"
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
                <div className="mt-10 hidden flex-wrap items-center justify-between gap-4 lg:flex">
                  <p className="text-sm text-ink-3 tabular-nums">
                    Showing {count.format(first)}–{count.format(last)} of {count.format(total)}
                  </p>
                  <Pagination basePath={basePath} listing={listing} pageCount={data.pageCount ?? 1} />
                </div>
              )}
            </ListingResults>
          </section>
        </div>
      </div>
    </ListingPendingProvider>
  );
}
