// Imported as '@rp/shared/catalog', not from the main entry, so code that only needs formatPKR() etc. doesn't
// pull zod into the browser bundle.
import { z } from 'zod';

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
  /** Rounded percentage off, when it is at least 1%. */
  percentOff?: number;
}

/** One price line per edition: the sale price if there is one, with the old price and percentage off. */
export function effectivePrice(e: { pricePaisa: number; salePricePaisa: number | null }): Price {
  if (e.salePricePaisa == null || e.salePricePaisa >= e.pricePaisa) return { pricePaisa: e.pricePaisa };
  const percentOff = Math.round(((e.pricePaisa - e.salePricePaisa) / e.pricePaisa) * 100);
  return { pricePaisa: e.salePricePaisa, wasPaisa: e.pricePaisa, ...(percentOff >= 1 ? { percentOff } : {}) };
}

export const LIST_SORTS = ['newest', 'bestselling', 'price_asc', 'price_desc', 'title'] as const;
export type ListSort = (typeof LIST_SORTS)[number];
/** Statuses a shopper can filter by (unavailable editions are listed but not offered as a filter). */
export const AVAILABILITY_FILTERS = ['in_stock', 'on_order', 'preorder', 'out_of_stock'] as const;

/** URL slugs: lowercase letters and digits in hyphen-separated groups (see slugify()). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Comma-separated query value → array of distinct items, each checked by `item`. */
const list = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) =>
      typeof v === 'string'
        ? [
            ...new Set(
              v
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ]
        : v,
    z.array(item).min(1).max(20),
  );
const paisa = z.coerce.number().int().min(0).max(100_000_000);

/**
 * Query string of GET /api/v1/works. Page numbers (not cursors) so category pages have stable, crawlable
 * `?page=N` URLs; depth is capped because categories hold at most a few thousand works.
 */
export const listQuerySchema = z
  .object({
    category: z
      .string()
      .regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/)
      .max(300)
      .optional(),
    author: z.string().regex(SLUG_PATTERN).max(120).optional(),
    language: list(z.string().regex(/^[a-z]{2,3}$/)).optional(),
    format: list(z.enum(BOOK_FORMATS)).optional(),
    availability: list(z.enum(AVAILABILITY_FILTERS)).optional(),
    publisher: list(z.string().regex(SLUG_PATTERN).max(120)).optional(),
    priceMin: paisa.optional(),
    priceMax: paisa.optional(),
    sort: z.enum(LIST_SORTS).default('newest'),
    page: z.coerce.number().int().min(1).max(500).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(24),
  })
  .refine((q) => q.priceMin == null || q.priceMax == null || q.priceMin <= q.priceMax, {
    message: 'priceMin must not be above priceMax',
    path: ['priceMin'],
  });

export type ListQuery = z.infer<typeof listQuerySchema>;
