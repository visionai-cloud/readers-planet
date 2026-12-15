// Pure catalog rules shared by the API and the storefront. No zod here: the browser bundle imports this file.
// The request schema lives in catalog-query.ts (server side).

/** Mirrors the Prisma enums; shared so the web app doesn't import the database package. */
export const BOOK_FORMATS = ['PAPERBACK', 'HARDCOVER', 'BOARD_BOOK', 'SPIRAL', 'BOX_SET', 'OTHER'] as const;
export type BookFormat = (typeof BOOK_FORMATS)[number];
export type Supply = 'STOCKED' | 'ON_ORDER' | 'PREORDER' | 'OUT_OF_PRINT';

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

/** URL slugs: lowercase letters and digits in hyphen-separated groups (see slugify()). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
