import type { AVAILABILITY_FILTERS, BookFormat, ListSort } from '@rp/shared/catalog';

// Every storefront URL is built here, so links and routes can't drift apart.

export const bookHref = (slug: string) => `/books/${encodeURIComponent(slug)}`;
export const authorHref = (slug: string) => `/authors/${encodeURIComponent(slug)}`;
export const categoryHref = (path: string) => `/categories/${path.split('/').map(encodeURIComponent).join('/')}`;
export const searchHref = (q: string) => `/search?${new URLSearchParams({ q })}`;
export const helpHref = (slug: string) => `/help/${encodeURIComponent(slug)}`;
export const CATEGORIES_HREF = '/categories';
export const AUTHORS_HREF = '/authors';
export const REQUEST_BOOK_HREF = '/request-a-book';
/** Request a book with the title filled in (from a search that found nothing). */
export const requestBookHref = (title?: string) =>
  title?.trim() ? `${REQUEST_BOOK_HREF}?${new URLSearchParams({ title: title.trim() })}` : REQUEST_BOOK_HREF;
export const PRINT_HREF = '/print';
/** A print job's own page, opened with its secret (from the job's form, or the account). */
export const printJobHref = (number: number, token: string) =>
  `/print/jobs/${number}?${new URLSearchParams({ t: token })}`;
export const SIGN_IN_HREF = '/sign-in';
export const FORGOT_PASSWORD_HREF = '/forgot-password';
export const ACCOUNT_HREF = '/account';
export const WISHLIST_HREF = '/account/wishlist';
/** The wishlist for anyone: a guest's (kept in their browser), or for a signed-in customer, their account's. */
export const SAVED_HREF = '/wishlist';
export const ADDRESSES_HREF = '/account/addresses';
export const PROFILE_HREF = '/account/profile';
export const PRINT_JOBS_HREF = '/account/print-jobs';
/** The sign-in page, coming back to `next` (a page of the store) afterwards. */
export const signInHref = (next: string) => `${SIGN_IN_HREF}?${new URLSearchParams({ next })}`;

/**
 * Listing filters: the parameters of GET /api/v1/works, typed from @rp/shared so the storefront can't send a value the
 * API's schema rejects. Relevance needs a search, which listings don't have.
 */
export interface ListingFilter {
  sort?: Exclude<ListSort, 'relevance'>;
  language?: string[];
  format?: BookFormat[];
  availability?: (typeof AVAILABILITY_FILTERS)[number][];
  /** Only books on sale (the "High discounts" link). */
  sale?: boolean;
}

/** A query string with only the parameters that are set; lists comma-separated, as the API reads them. */
export function queryString(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params) as [string, unknown][]) {
    if (value == null) continue;
    const text = Array.isArray(value) ? value.join(',') : String(value);
    if (text) search.set(key, text);
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

/** The all-books listing (the shelves' "View all"), with only the filters that are set. */
export const booksHref = (filter: ListingFilter = {}) => `/books${queryString(filter)}`;

/** Books on sale: the "High discounts" link. */
export const SALE_HREF = booksHref({ sale: true });
