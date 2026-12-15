// Every storefront URL is built here, so links and routes can't drift apart.

export const bookHref = (slug: string) => `/books/${encodeURIComponent(slug)}`;
export const authorHref = (slug: string) => `/authors/${encodeURIComponent(slug)}`;
export const categoryHref = (path: string) => `/categories/${path.split('/').map(encodeURIComponent).join('/')}`;
export const searchHref = (q: string) => `/search?${new URLSearchParams({ q })}`;

/** Filters of the all-books listing; the same names as GET /api/v1/works. */
export interface BooksFilter {
  sort?: 'newest' | 'bestselling' | 'price_asc' | 'price_desc' | 'title';
  language?: string[];
  availability?: string[];
}

/** The all-books listing (the shelves' "View all"), with only the filters that are set. */
export function booksHref(filter: BooksFilter = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) {
    const text = Array.isArray(value) ? value.join(',') : value;
    if (text) params.set(key, text);
  }
  const query = params.toString();
  return query ? `/books?${query}` : '/books';
}
