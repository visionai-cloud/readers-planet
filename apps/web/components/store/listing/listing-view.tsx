import type { WorkListResponse } from '@rp/shared/catalog';
import { ChevronLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { BookCard } from '@/components/store/book-card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { buttonVariants } from '@/components/ui/button';
import { LinkPending } from '@/components/store/link-pending';
import { filterCount, hasFilters, listingHref, PAGE_SIZE, withoutFilters, type Listing } from '@/lib/listing';
import { AppliedFilters } from './applied-filters';
import { Breadcrumbs } from './breadcrumbs';
import { FilterFields } from './filter-fields';
import { FilterSheet } from './filter-sheet';
import { ListingForm } from './listing-form';
import { ListingPendingProvider, ListingResults } from './listing-pending';
import { Pagination } from './pagination';
import { SortForm } from './sort-form';

const count = new Intl.NumberFormat('en');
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
  /** What an empty listing says when no filter is set (filters have their own message). */
  empty?: { title: string; description: string; action: { label: string; href: string } };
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
  empty = DEFAULT_EMPTY,
}: ListingViewProps) {
  const total = data.total ?? 0;
  const formKey = listingHref(basePath, listing);
  const clearHref = listingHref(basePath, withoutFilters(listing));
  const activeCount = filterCount(listing);
  const first = (listing.page - 1) * PAGE_SIZE + 1;
  const last = first + data.items.length - 1;

  return (
    <ListingPendingProvider>
      <div className="mx-auto max-w-[1280px] px-4 pt-3 pb-4 lg:px-8 lg:pt-6">
        <Breadcrumbs trail={trail} />
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 pt-1">
          <h1 className="font-serif text-[28px] leading-tight font-bold tracking-tight lg:text-[40px]">{title}</h1>
          {titleUr && (
            <span lang="ur" dir="rtl" className="font-urdu text-xl text-ink-3 lg:text-2xl">
              {titleUr}
            </span>
          )}
          <p aria-live="polite" className="text-[15px] text-ink-3">
            {books(total)}
          </p>
        </div>

        {intro}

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
            </ul>
          </nav>
        )}

        <div className="mt-4 flex gap-2.5 lg:hidden">
          {data.facets && (
            <FilterSheet
              action={basePath}
              formKey={formKey}
              activeCount={activeCount}
              total={total}
              clearHref={clearHref}
            >
              <FilterFields listing={listing} facets={data.facets} idPrefix="sheet" />
            </FilterSheet>
          )}
          <SortForm action={basePath} listing={listing} id="sort-phone" />
        </div>
        <div className="mt-3 lg:hidden">
          <AppliedFilters basePath={basePath} listing={listing} facets={data.facets} />
        </div>
        {data.facets && (
          // Without JavaScript the filter sheet can't open: phones get the filters as a plain form instead.
          <noscript>
            <style>{'[data-js-only] { display: none !important; }'}</style>
            <form action={basePath} method="get" className="mt-4 border-y border-line lg:hidden">
              <FilterFields listing={listing} facets={data.facets} idPrefix="noscript" />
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
                <FilterFields listing={listing} facets={data.facets} idPrefix="sidebar" />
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
                    <li key={book.slug} className="min-w-0">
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

              {(data.pageCount ?? 1) > 1 && (
                <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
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
