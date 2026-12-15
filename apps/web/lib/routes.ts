import type { AVAILABILITY_FILTERS, BookFormat, ListSort } from '@rp/shared/catalog';

// Every storefront URL is built here, so links and routes can't drift apart.

export const bookHref = (slug: string) => `/books/${encodeURIComponent(slug)}`;
export const authorHref = (slug: string) => `/authors/${encodeURIComponent(slug)}`;
export const categoryHref = (path: string) => `/categories/${path.split('/').map(encodeURIComponent).join('/')}`;
export const searchHref = (q: string) => `/search?${new URLSearchParams({ q })}`;

/**
 * Listing filters: the parameters of GET /api/v1/works, typed from @rp/shared so the storefront can't send a value the
 * API's schema rejects. Relevance needs a search, which listings don't have.
 */
export interface ListingFilter {
  sort?: Exclude<ListSort, 'relevance'>;
  language?: string[];
  format?: BookFormat[];
  availability?: (typeof AVAILABILITY_FILTERS)[number][];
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
