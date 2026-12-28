// Pure catalog rules shared by the API and the storefront. No zod here: the browser bundle imports this file.
// The request schema lives in catalog-query.ts (server side).
// Types only from content.ts (which imports zod): erased in the build, so the browser bundle stays zod-free.
import type { GoodreadsRating } from './content';
import type { SamplePage } from './look-inside';

/** Mirrors the Prisma enums; shared so the web app doesn't import the database package. */
export const BOOK_FORMATS = ['PAPERBACK', 'HARDCOVER', 'BOARD_BOOK', 'SPIRAL', 'BOX_SET', 'OTHER'] as const;
export type BookFormat = (typeof BOOK_FORMATS)[number];
export const SUPPLIES = ['STOCKED', 'ON_ORDER', 'PREORDER', 'OUT_OF_PRINT'] as const;
export type Supply = (typeof SUPPLIES)[number];

export const AVAILABILITY_STATES = ['in_stock', 'on_order', 'preorder', 'out_of_stock', 'unavailable'] as const;
export type AvailabilityState = (typeof AVAILABILITY_STATES)[number];

export interface Availability {
  state: AvailabilityState;
  /** Whether Add to cart is offered. */
  canBuy: boolean;
  /** On order: expected wait in days. */
  etaDays?: number;
  /** Pre-order: release date, YYYY-MM-DD. */
  releaseDate?: string;
}

/**
 * What a shopper sees for an edition. The API's SQL filter (apps/api catalog queries) uses the same rules;
 * an integration test keeps the two in step.
 */
export function availabilityOf(e: {
  stockQty: number;
  supply: Supply;
  etaDays: number | null;
  releaseDate: Date | null;
}): Availability {
  if (e.stockQty > 0) return { state: 'in_stock', canBuy: true };
  switch (e.supply) {
    case 'ON_ORDER':
      return { state: 'on_order', canBuy: true, ...(e.etaDays != null ? { etaDays: e.etaDays } : {}) };
    case 'PREORDER':
      return {
        state: 'preorder',
        canBuy: true,
        ...(e.releaseDate ? { releaseDate: e.releaseDate.toISOString().slice(0, 10) } : {}),
      };
    case 'STOCKED':
      return { state: 'out_of_stock', canBuy: false };
    case 'OUT_OF_PRINT':
      return { state: 'unavailable', canBuy: false };
  }
}

export interface Price {
  /** What the shopper pays, in paisa. */
  pricePaisa: number;
  /** The normal price, when on sale. */
  wasPaisa?: number;
  /** Percentage off, rounded down, when it is at least 1%. */
  percentOff?: number;
}

/** One price line per edition: the sale price if there is one, with the old price and percentage off. */
export function effectivePrice(e: { pricePaisa: number; salePricePaisa: number | null }): Price {
  if (e.salePricePaisa == null || e.salePricePaisa >= e.pricePaisa) return { pricePaisa: e.pricePaisa };
  // Rounded down, so a badge never overstates the discount (24.5% shows as 24%).
  const percentOff = Math.floor(((e.pricePaisa - e.salePricePaisa) / e.pricePaisa) * 100);
  return { pricePaisa: e.salePricePaisa, wasPaisa: e.pricePaisa, ...(percentOff >= 1 ? { percentOff } : {}) };
}

export const LIST_SORTS = ['relevance', 'newest', 'bestselling', 'price_asc', 'price_desc', 'title'] as const;
export type ListSort = (typeof LIST_SORTS)[number];
/** Statuses a shopper can filter by (unavailable editions are listed but not offered as a filter). */
export const AVAILABILITY_FILTERS = ['in_stock', 'on_order', 'preorder', 'out_of_stock'] as const;
/** The Goodreads rating filter's steps, in stars and up (design: Category.dc.html, "4 stars and up", "3 stars and up"). */
export const RATING_FILTERS = [4, 3] as const;

/** URL slugs: lowercase letters and digits in hyphen-separated groups (see slugify()). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Category levels the store serves (`/categories/a/b/c/d/e/f`); staff can't add or move categories deeper. */
export const MAX_CATEGORY_LEVELS = 6;

// Response shapes of the public catalog API (docs/API.md). The API's own functions are typed with these, so the
// storefront and the API can't drift apart without a type error.

/** A node of GET /api/v1/categories. */
export interface CategoryNode {
  path: string;
  name: string;
  nameUr: string | null;
  workCount: number;
  children: CategoryNode[];
}

/** One card in a listing: a book shown with its best matching edition. */
export interface WorkCard {
  slug: string;
  title: string;
  titleUr: string | null;
  authors: { slug: string; name: string }[];
  editionCount: number;
  /** On Goodreads, typed by staff; null for none. */
  rating: GoodreadsRating | null;
  edition: {
    id: string;
    format: BookFormat;
    languageCode: string;
    coverPath: string | null;
    price: Price;
    availability: Availability;
  };
}

export interface FacetValue {
  value: string;
  count: number;
  label?: string;
}

/** GET /api/v1/works. `total` and `pageCount` are null only for internal callers that skip counting. */
export interface WorkList {
  items: WorkCard[];
  total: number | null;
  page: number;
  pageSize: number;
  pageCount: number | null;
  facets: {
    language: FacetValue[];
    format: FacetValue[];
    availability: FacetValue[];
    publisher: FacetValue[];
    /** Authors (AUTHOR role), with their names as labels. */
    author: FacetValue[];
    /** Works on sale (a sale price below the normal one), under every other filter: the On sale filter's count. */
    onSale: number;
    /**
     * Works rated at least 4 and at least 3 stars on Goodreads (values `4`, `3`; none at 0), under every other filter:
     * the Goodreads rating filter's steps (RATING_FILTERS).
     */
    rating: FacetValue[];
  } | null;
}

/** The category a listing is filtered by (GET /api/v1/works?category=…): its trail from the root, and its children. */
export interface ListingCategory {
  path: string;
  name: string;
  nameUr: string | null;
  /** Root first, ending with this category. */
  breadcrumb: { path: string; name: string }[];
  children: Omit<CategoryNode, 'children'>[];
}

/** The full GET /api/v1/works response. */
export interface WorkListResponse extends WorkList {
  category?: ListingCategory;
}

export const CONTRIBUTOR_ROLES = ['AUTHOR', 'TRANSLATOR', 'EDITOR', 'ILLUSTRATOR', 'COMPILER', 'FOREWORD'] as const;
export type ContributorRole = (typeof CONTRIBUTOR_ROLES)[number];
export type WorkRelation = 'TRANSLATION' | 'ADAPTATION' | 'ABRIDGEMENT';

export interface Credit {
  slug: string;
  name: string;
  role: ContributorRole;
}

/** A linked book in a book page's "original" and "translations": what its card needs. */
export interface LinkedWork {
  slug: string;
  title: string;
  titleUr: string | null;
  originalLanguage: string | null;
}

/** GET /api/v1/works/:slug: one book with every live edition, in display order (buyable, default, cheapest). */
export interface WorkDetail {
  slug: string;
  title: string;
  titleUr: string | null;
  description: string | null;
  /** On Goodreads, typed by staff; null for none. */
  rating: GoodreadsRating | null;
  originalLanguage: string | null;
  contributors: Credit[];
  editions: {
    id: string;
    isbn13: string | null;
    titleAsPrinted: string;
    titleAsPrintedUr: string | null;
    languageCode: string;
    format: BookFormat;
    publisher: { slug: string; name: string } | null;
    editionStatement: string | null;
    /** YYYY-MM-DD. */
    publishedOn: string | null;
    pages: number | null;
    widthMm: number | null;
    heightMm: number | null;
    weightGrams: number | null;
    coverPath: string | null;
    /** Look inside: a YouTube link (look-inside.ts), and the sample pages in order. */
    videoUrl: string | null;
    samplePages: SamplePage[];
    isDefault: boolean;
    price: Price;
    availability: Availability;
    contributors: Credit[];
  }[];
  original: LinkedWork | null;
  translations: (LinkedWork & {
    relationType: WorkRelation | null;
    editions: {
      id: string;
      format: BookFormat;
      languageCode: string;
      publisher: { slug: string; name: string } | null;
      price: Price;
      availability: Availability;
    }[];
  })[];
  categories: { path: string; name: string; isPrimary: boolean }[];
  /** The primary category's trail, root first. */
  breadcrumb: { path: string; name: string }[];
  series: { slug: string; name: string; position: number }[];
}

/** GET /api/v1/contributors/:slug: an author's page. Their books come from GET /api/v1/works?author=. */
export interface ContributorProfile {
  slug: string;
  name: string;
  nameUr: string | null;
  bio: string | null;
  /** A few words under their name, like "Novelist and screenwriter"; null for none. */
  tagline: string | null;
  /** In the public covers bucket; null for none (the page shows their initials). */
  photoPath: string | null;
  workCount: number;
  /** The languages their books are on sale in, the one most of their books are in first. */
  languages: string[];
  /** Active editions of those books, as their book pages list them (out of stock and out of print included). */
  editionCount: number;
  series: {
    slug: string;
    name: string;
    works: {
      position: number;
      slug: string;
      title: string;
      titleUr: string | null;
      /** The edition a card shows for the book: its language and price. */
      languageCode: string;
      price: Price;
      /** Every language the book's editions are in, the shown one first. */
      languages: string[];
      /** The edition its card shows: for the cover beside it, and Buy the set. */
      edition: { id: string; format: BookFormat; coverPath: string | null; availability: Availability };
    }[];
  }[];
}

/**
 * A pairing shows once at least this many different customers (phone numbers) made it in counted sales, so no one
 * customer's basket can be read off a page.
 */
export const MIN_PAIRING_CUSTOMERS = 2;

/** GET /api/v1/works/:slug/also-bought: books bought with this one, from counted sales (confirmed, kept, not refunded). */
export interface AlsoBought {
  /** Bought by the same customers, in any of their orders (design: "Readers also bought"), most customers first. */
  alsoBought: WorkCard[];
  /** In the same orders, and orderable now (design: the Added sheet's "Often bought together"). */
  together: WorkCard[];
}

/** GET /api/v1/contributors/:slug/also-like: authors whose books this author's readers bought too, most readers first. */
export interface AlsoLike {
  authors: { slug: string; name: string; nameUr: string | null; photoPath: string | null }[];
}

/** GET /api/v1/search/suggest: a few books and authors while the shopper types. */
export interface SearchSuggestions {
  works: Omit<WorkCard, 'editionCount'>[];
  authors: { slug: string; name: string; nameUr: string | null; workCount: number }[];
}

/** Books per sitemap file: well under the format's 50,000 URLs, and a reply small enough for Next's data cache. */
export const SITEMAP_PAGE_SIZE = 10_000;

/** GET /api/v1/sitemap: what the store's sitemap index and its first file need. */
export interface SitemapIndexResponse {
  /** Visible categories with at least one visible book. */
  categories: { path: string }[];
  /** Authors (AUTHOR role) of at least one visible book. */
  authors: { slug: string }[];
  /** Pages of GET /api/v1/sitemap/works (SITEMAP_PAGE_SIZE books each). */
  workPages: number;
}

/** GET /api/v1/sitemap/works?page=: visible books by slug; `updatedAt` (ISO 8601) is the book's or an edition's latest. */
export interface SitemapWorksResponse {
  items: { slug: string; updatedAt: string }[];
}

/** A book's Goodreads rating from its two columns, or null when staff haven't entered one. */
export const goodreadsOf = (w: {
  goodreadsRating: number | null;
  goodreadsCount: number | null;
}): GoodreadsRating | null =>
  w.goodreadsRating != null && w.goodreadsCount != null ? { rating: w.goodreadsRating, count: w.goodreadsCount } : null;
