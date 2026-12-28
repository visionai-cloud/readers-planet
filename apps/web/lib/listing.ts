import { isSearchText, paisaToRupees, parseRupeesToPaisa } from '@rp/shared';
import {
  AVAILABILITY_FILTERS,
  BOOK_FORMATS,
  LIST_SORTS,
  RATING_FILTERS,
  SLUG_PATTERN,
  type BookFormat,
} from '@rp/shared/catalog';
import type { WorkListResponse } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import type { WorksQuery } from './api';
import { languageName } from './edition';
import { queryString, type ListingFilter } from './routes';

// A listing page's state lives in its URL (`/categories/fiction?language=ur&page=2`), so every filtered page can be
// linked, bookmarked and crawled. Values the API would reject are dropped rather than failing the page: an old link
// or an edited URL still shows books.

export const PAGE_SIZE = 24;
/** Phones' "Show more books" shows pages 1 to N together, up to this many; past it, numbered pages go on. */
export const MAX_UPTO = 5;
/** The API serves pages 1–500. */
const MAX_PAGE = 500;
/** The API accepts up to 20 values per filter. */
const MAX_VALUES = 20;
const MAX_PRICE_PAISA = 100_000_000;
/** BCP 47 tag as stored on editions, the same rule as the API's. */
const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

type ListingSort = NonNullable<ListingFilter['sort']>;
type AvailabilityFilter = (typeof AVAILABILITY_FILTERS)[number];
type RatingFilter = (typeof RATING_FILTERS)[number];
const RATINGS = RATING_FILTERS.map(String);

export interface Listing {
  /** Search text (the search page): 2–100 characters, as the API accepts. */
  q?: string;
  /** Unset means the API's default: most relevant first when searching, newest first otherwise. */
  sort?: ListingSort;
  language: string[];
  format: BookFormat[];
  availability: AvailabilityFilter[];
  publisher: string[];
  /** Author slugs (the Author filter; an author's own page is scoped by its address instead). */
  authors: string[];
  /** Paisa; the URL shows rupees. */
  priceMin?: number;
  priceMax?: number;
  /** Only books on sale. */
  sale?: true;
  /** Only books rated this many stars and up on Goodreads. */
  rating?: RatingFilter;
  page: number;
  /** Phones' "Show more books": pages 1 to `upto` together (2 to MAX_UPTO); `page` is then 1. */
  upto?: number;
}

export type SearchParams = Record<string, string | string[] | undefined>;

/** Comma lists and repeated keys, trimmed, without blanks or duplicates, keeping only values `valid` accepts. */
function values<T extends string>(raw: string | string[] | undefined, valid: (v: string) => v is T): T[] {
  const all = [raw ?? []]
    .flat()
    .flatMap((v) => v.split(','))
    .map((v) => v.trim());
  return [...new Set(all.filter(valid))].slice(0, MAX_VALUES);
}

const one = (raw: string | string[] | undefined) => (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
const isOneOf =
  <T extends string>(options: readonly T[]) =>
  (v: string): v is T =>
    (options as readonly string[]).includes(v);

function price(raw: string | string[] | undefined): number | undefined {
  const paisa = parseRupeesToPaisa(one(raw));
  return paisa != null && paisa <= MAX_PRICE_PAISA ? paisa : undefined;
}

/** `search`: read the search text too (the search page only; elsewhere `?q=` would make extra copies of a page). */
export function readListing(sp: SearchParams, { search = false } = {}): Listing {
  const listing: Listing = {
    language: values(sp.language, (v): v is string => LANGUAGE.test(v)),
    format: values(sp.format, isOneOf(BOOK_FORMATS)),
    availability: values(sp.availability, isOneOf(AVAILABILITY_FILTERS)),
    publisher: values(sp.publisher, (v): v is string => v.length <= 120 && SLUG_PATTERN.test(v)),
    authors: values(sp.authors, (v): v is string => v.length <= 120 && SLUG_PATTERN.test(v)),
    page: 1,
  };
  const q = one(sp.q);
  if (search && isSearchText(q)) listing.q = q;
  const sort = one(sp.sort);
  // The default sort (relevance when searching, newest otherwise) is left out, so each listing has one URL;
  // relevance without a search means nothing.
  const defaultSort = listing.q ? 'relevance' : 'newest';
  if (sort !== defaultSort && sort !== 'relevance' && isOneOf(LIST_SORTS)(sort)) listing.sort = sort as ListingSort;
  const page = one(sp.page);
  if (/^\d+$/.test(page) && Number(page) >= 1 && Number(page) <= MAX_PAGE) listing.page = Number(page);
  const upto = one(sp.upto);
  if (/^\d+$/.test(upto) && Number(upto) >= 2 && Number(upto) <= MAX_UPTO) {
    listing.upto = Number(upto);
    listing.page = 1;
  }

  let [min, max] = [price(sp.priceMin), price(sp.priceMax)];
  if (min != null && max != null && min > max) [min, max] = [max, min];
  if (min != null) listing.priceMin = min;
  if (max != null) listing.priceMax = max;
  if (one(sp.sale) === 'true') listing.sale = true;
  // Both steps ticked: the lower one, which takes in the other.
  const ratings = values(sp.rating, isOneOf(RATINGS));
  if (ratings.length) listing.rating = Math.min(...ratings.map(Number)) as RatingFilter;
  return listing;
}

/** The API query for one page of the listing, with filter counts. */
export function listingQuery(l: Listing, category?: string): WorksQuery {
  const { upto: _upto, ...query } = l;
  return { ...(category ? { category } : {}), ...query, pageSize: PAGE_SIZE, facets: true };
}

const rupees = (paisa: number | undefined) => (paisa == null ? undefined : paisaToRupees(paisa));

/**
 * The sort and filters as URL values (lists comma-separated, prices in rupees; blank or undefined when unset). The
 * one serialization for links and for the forms' hidden fields, so a new filter can't be dropped by one of them.
 */
export function listingParams(l: Listing): Record<string, string | undefined> {
  return {
    q: l.q,
    sort: l.sort,
    language: l.language.join(','),
    format: l.format.join(','),
    availability: l.availability.join(','),
    publisher: l.publisher.join(','),
    authors: l.authors.join(','),
    priceMin: rupees(l.priceMin),
    priceMax: rupees(l.priceMax),
    sale: l.sale ? 'true' : undefined,
    rating: l.rating != null ? String(l.rating) : undefined,
  };
}

/** The listing's URL: only what is set, page 1 left out. */
export const listingHref = (base: string, l: Listing) =>
  base + queryString({ ...listingParams(l), page: l.page > 1 ? l.page : undefined, upto: l.upto });

/** The page a listing is on for page links: with Show more books (`upto=N`), page N, the last one shown. */
export const pagesFrom = (l: Listing) => l.upto ?? l.page;

/** A page link under a listing: that one page, without Show more books. */
export const pageHref = (base: string, l: Listing, page: number) => listingHref(base, { ...l, page, upto: undefined });

/**
 * How far through the list a phone has got with Show more books: how many books show, the `upto` that shows the next
 * page too, and whether there is more to show that way (past MAX_UPTO, numbered pages go on).
 */
export function shownSoFar(l: Listing, shown: number, total: number) {
  const next = Math.max(l.upto ?? 1, l.page) + 1;
  return { shown, next, more: shown < total && next <= MAX_UPTO };
}

/**
 * The URL a submitted filter or sort form leads to: its fields read like a URL and written back like a link, so
 * the same listing always has the same URL (order, default sort, prices). Forms carry no page: a change starts at 1.
 */
export function formHref(base: string, fields: Iterable<[string, string]>): string {
  const params: SearchParams = {};
  for (const [key, value] of fields) params[key] = [params[key] ?? []].flat().concat(value);
  // Only the search page's forms carry a search text, so it can always be read here.
  return listingHref(base, { ...readListing(params, { search: true }), page: 1 });
}

/** How many filter values and price bounds are set (the Filter button's badge). */
export const filterCount = (l: Listing) =>
  l.language.length +
  l.format.length +
  l.availability.length +
  l.publisher.length +
  l.authors.length +
  (l.priceMin != null ? 1 : 0) +
  (l.priceMax != null ? 1 : 0) +
  (l.sale ? 1 : 0) +
  (l.rating != null ? 1 : 0);

export const hasFilters = (l: Listing) => filterCount(l) > 0;

type ListFilter = 'language' | 'format' | 'availability' | 'publisher' | 'authors';

/** The listing without one filter value (or a price bound), back on page 1: the target of an applied-filter chip. */
export function withoutValue(
  l: Listing,
  key: ListFilter | 'priceMin' | 'priceMax' | 'sale' | 'rating',
  value?: string,
): Listing {
  if (key === 'priceMin' || key === 'priceMax' || key === 'sale' || key === 'rating') {
    return { ...l, [key]: undefined, page: 1, upto: undefined };
  }
  return { ...l, [key]: (l[key] as string[]).filter((v) => v !== value), page: 1, upto: undefined };
}

/** The listing with every filter cleared, keeping the search and the sort. */
export const withoutFilters = (l: Listing): Listing => ({
  ...(l.q ? { q: l.q } : {}),
  sort: l.sort,
  language: [],
  format: [],
  availability: [],
  publisher: [],
  authors: [],
  page: 1,
});

/**
 * Page links: the first, the last, and the current page with its neighbours; `gap` stands for the pages skipped.
 * A gap that would hide a single page shows that page instead, and up to seven pages are all listed.
 */
export function pageItems(current: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const shown = new Set([1, count, current - 1, current, current + 1].filter((p) => p >= 1 && p <= count));
  const pages = [...shown].sort((a, b) => a - b);
  const items: (number | 'gap')[] = [];
  for (const p of pages) {
    const prev = items.at(-1);
    if (typeof prev === 'number' && p - prev === 2) items.push(prev + 1);
    else if (typeof prev === 'number' && p - prev > 2) items.push('gap');
    items.push(p);
  }
  return items;
}

/**
 * Metadata for a listing page. The canonical link is the page itself (with its page number); a filtered or re-sorted
 * copy points at the plain listing and stays out of search results, so search engines index each listing once.
 * `allowIndexing` is the site-wide switch (ALLOW_INDEXING).
 */
export function listingMetadata(
  origin: string,
  {
    title,
    description,
    path,
    listing,
    allowIndexing,
  }: { title: string; description: string; path: string; listing: Listing; allowIndexing: boolean },
): Metadata {
  const variant = hasFilters(listing) || listing.sort != null || listing.q != null || listing.upto != null;
  const canonical = new URL(variant ? path : listingHref(path, listing), origin);
  return {
    title,
    description,
    alternates: { canonical: canonical.toString() },
    // Before launch the whole site is noindex, nofollow (app/layout.tsx); a variant must not loosen that.
    ...(variant ? { robots: { index: false, follow: allowIndexing } } : {}),
  };
}

export interface QuickFilter {
  label: string;
  count: number;
  href: string;
  /** This chip is the listing's whole filter. */
  current: boolean;
}

/**
 * An author's All books chips (design: m-author.html): All, each language, and In stock, each one filter on its own
 * (keeping the sort), with its count from `facets` (counted without filters). Only chips that narrow the list; none
 * at all when no chip would.
 */
export function quickFilters(base: string, l: Listing, facets: WorkListResponse['facets'], all: number): QuickFilter[] {
  if (!facets) return [];
  const plain: Listing = { ...withoutFilters(l), upto: undefined };
  const only = (patch: Partial<Listing>) => listingHref(base, { ...plain, ...patch });
  const alone = filterCount(l) === 1;
  const chips: QuickFilter[] = [];
  const languages = facets.language.filter((f) => f.count > 0);
  if (languages.length > 1) {
    for (const f of languages) {
      chips.push({
        label: languageName(f.value),
        count: f.count,
        href: only({ language: [f.value] }),
        current: alone && l.language[0] === f.value,
      });
    }
  }
  const inStock = facets.availability.find((f) => f.value === 'in_stock')?.count ?? 0;
  if (inStock > 0 && inStock < all) {
    chips.push({
      label: 'In stock',
      count: inStock,
      href: only({ availability: ['in_stock'] }),
      current: alone && l.availability[0] === 'in_stock',
    });
  }
  if (chips.length === 0) return [];
  return [{ label: 'All', count: all, href: listingHref(base, plain), current: !hasFilters(l) }, ...chips];
}

/** The price filter's shortcuts (design: Category.dc.html), in paisa: under Rs 1,000, Rs 1,000–2,000, over Rs 2,000. */
const PRICE_BANDS: { label: string; min?: number; max?: number }[] = [
  { label: 'Under Rs 1,000', max: 99_999 },
  { label: 'Rs 1,000–2,000', min: 100_000, max: 200_000 },
  { label: 'Over Rs 2,000', min: 200_001 },
];

/** Each price shortcut as a link setting both bounds (the rest of the listing kept, from page 1), and whether it is set. */
export function priceBands(base: string, l: Listing): { label: string; href: string; current: boolean }[] {
  return PRICE_BANDS.map((b) => ({
    label: b.label,
    href: listingHref(base, { ...l, priceMin: b.min, priceMax: b.max, page: 1, upto: undefined }),
    current: l.priceMin === b.min && l.priceMax === b.max,
  }));
}
