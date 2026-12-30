import type { WorkListResponse } from '@rp/shared/catalog';
import Link from 'next/link';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import { buttonVariants } from '@/components/ui/button';
import { bookCount } from '@/lib/categories';
import type { Contents } from '@/lib/contents';
import { filterCount, hasFilters, listingHref, withoutFilters, type Listing } from '@/lib/listing';
import { requestBookHref } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { AppliedFilters } from './applied-filters';
import { Breadcrumbs } from './breadcrumbs';
import { FilterFields } from './filter-fields';
import { FilterSheet } from './filter-sheet';
import { ListingBooks, type ListingEmpty } from './listing-books';
import { ListingForm } from './listing-form';
import { ListingPendingProvider } from './listing-pending';
import { OpenBook } from './open-book';
import { SearchDrawer } from './search-drawer';
import { SortForm } from './sort-form';

interface ListingViewProps {
  /** The listing's path, without a query. */
  basePath: string;
  title: string;
  titleUr?: string | null;
  trail: { name: string; path: string }[];
  listing: Listing;
  data: WorkListResponse;
  /** The words searched for: the results come from a drawer of the card catalogue. */
  search?: string;
  /** The open book at the top, for a category (its `path`) or All books. Without either, the title stands alone. */
  book?: { path?: string; contents: Contents };
  /** What a WhatsApp question from this listing is about ("I'm looking for a book in Fiction"). */
  topic?: string;
  /** What an empty listing says when no filter is set (filters have their own message). */
  empty?: ListingEmpty;
  /** Phones: the last button after the shelves, to every category. */
  seeAllHref?: string;
}

const DEFAULT_EMPTY = {
  title: 'No books here yet',
  description: 'Browse all books instead.',
  action: { label: 'All books', href: '/books' },
};

/**
 * A page of books with filters: the open book (its shelves are the way to narrower categories), filters (a sheet on
 * phones, a sidebar on desktop), sort, the books on their shelves and page links. Everything is in the URL and
 * rendered on the server.
 */
export function ListingView({
  basePath,
  title,
  titleUr,
  trail,
  listing,
  data,
  search,
  book,
  topic,
  empty = DEFAULT_EMPTY,
  seeAllHref,
}: ListingViewProps) {
  const total = data.total ?? 0;
  const formKey = listingHref(basePath, listing);
  const clearHref = listingHref(basePath, withoutFilters(listing));
  const filtered = hasFilters(listing);
  const fields = (idPrefix: string) =>
    data.facets && <FilterFields basePath={basePath} listing={listing} facets={data.facets} idPrefix={idPrefix} />;

  return (
    <ListingPendingProvider>
      {topic && <WhatsAppTopic topic={topic} />}
      <div className="mx-auto max-w-[1280px] px-4 pt-1 pb-4 lg:px-8 lg:pt-6">
        {/* On phones a search has no trail: it would only say "Search", under the search box. */}
        <div className={cn(search && 'max-lg:hidden')}>
          <Breadcrumbs trail={trail} />
        </div>
        {search ? (
          <SearchDrawer q={search} authors={data.facets?.author ?? []} />
        ) : book ? (
          <OpenBook
            path={book.path}
            title={title}
            titleUr={titleUr}
            // The title page counts the whole category; without that number, what is listed, when nothing narrows it.
            books={book.contents.count ?? (filtered ? null : total)}
            contents={book.contents}
            seeAllHref={seeAllHref}
          />
        ) : (
          <h1 className="mb-4 pt-1 font-serif text-[30px] leading-[1.1] font-[650] tracking-tight text-balance break-words lg:mt-3 lg:mb-9 lg:text-[44px]">
            {title}
          </h1>
        )}

        {/* Phones: Filter and Sort stay in reach under the header (65 px tall at every phone width) while the list
            scrolls (design: m-category.html). */}
        <div className="sticky top-[65px] z-10 -mx-4 flex items-center gap-2.5 border-b border-line bg-paper px-4 py-[9px] lg:hidden">
          {data.facets && (
            <FilterSheet
              action={basePath}
              formKey={formKey}
              activeCount={filterCount(listing)}
              total={total}
              clearHref={clearHref}
            >
              {fields('sheet')}
            </FilterSheet>
          )}
          <SortForm action={basePath} listing={listing} id="sort-phone" prefixed />
          <p aria-live="polite" className="shrink-0 text-[15px] font-semibold text-ink-3 max-[359px]:sr-only">
            {bookCount(total)}
          </p>
        </div>
        <div className="mt-3 lg:hidden">
          <AppliedFilters basePath={basePath} listing={listing} facets={data.facets} />
        </div>
        {data.facets && (
          // Without JavaScript the filter sheet can't open: phones get the filters as a plain form instead.
          <noscript>
            <style>{'[data-js-only] { display: none !important; }'}</style>
            <form action={basePath} method="get" className="mt-4 border-t border-line lg:hidden">
              {fields('noscript')}
            </form>
          </noscript>
        )}

        <div className="mt-5 grid items-start gap-9 lg:mt-0 lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[228px_minmax(0,1fr)] xl:gap-[52px]">
          <aside aria-label="Filters" className="hidden lg:block">
            <div className="flex min-h-12 items-center justify-between border-b-[1.5px] border-line">
              <h2 className="text-[19px] font-bold">Filter</h2>
              {filtered && (
                <Link
                  href={clearHref}
                  scroll={false}
                  className="inline-flex min-h-11 items-center text-[15px] font-bold text-brand underline underline-offset-4 hover:decoration-2"
                >
                  Clear all
                </Link>
              )}
            </div>
            {data.facets && (
              <ListingForm stateKey={formKey} action={basePath}>
                {fields('sidebar')}
              </ListingForm>
            )}
          </aside>

          <section aria-label="Books" className="min-w-0">
            <div className="mb-[26px] hidden lg:block">
              <div className="flex min-h-12 items-center gap-4">
                <h2 aria-live="polite" className="flex-1 text-[19px] font-bold tabular-nums">
                  {bookCount(total)}
                </h2>
                <SortForm action={basePath} listing={listing} id="sort-desktop" />
              </div>
              {filtered && (
                <div className="mt-2.5">
                  <AppliedFilters basePath={basePath} listing={listing} facets={data.facets} clearAll={false} />
                </div>
              )}
            </div>

            <ListingBooks basePath={basePath} listing={listing} data={data} empty={empty} />
          </section>
        </div>

        <section
          aria-labelledby="cant-see-it"
          className="mt-14 flex flex-col items-start gap-5 rounded-[22px] bg-soft p-6 lg:mt-[72px] lg:flex-row lg:items-center lg:justify-between lg:px-10 lg:py-8"
        >
          <div className="max-w-2xl">
            <h2
              id="cant-see-it"
              className="font-serif text-[23px] leading-tight font-[650] tracking-tight text-balance lg:text-[27px]"
            >
              Looking for a book you don’t see here?
            </h2>
            <p className="mt-2 text-ink-3">
              Tell us the title and we’ll try to get it for you. We reply with a price and a delivery date, with no
              obligation to buy.
            </p>
          </div>
          <Link href={requestBookHref(listing.q)} className={buttonVariants()}>
            Request a book
          </Link>
        </section>
      </div>
    </ListingPendingProvider>
  );
}
