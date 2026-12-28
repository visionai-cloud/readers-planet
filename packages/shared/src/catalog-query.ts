// Request schemas for the catalog API. Server-side only (it imports zod); storefront components use catalog.ts.
import { z } from 'zod';
import { AVAILABILITY_FILTERS, BOOK_FORMATS, LIST_SORTS, SLUG_PATTERN } from './catalog';
import { isSearchText } from './search';

/**
 * Search text from a shopper: 2–100 characters, and at least 2 left after folding (two tatweels or two vowel marks
 * fold to nothing, which would otherwise match every book). Shared by /works?q= and /search/suggest.
 */
export const searchTextSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .refine(isSearchText, { message: 'Type at least 2 letters to search' });

/**
 * A list filter: accepts a comma-separated value (`en,ur`), repeated keys (`?language=en&language=ur`, which arrive
 * as an array) or both; trims, drops blanks and duplicates, then checks each item.
 */
const list = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (v) =>
      typeof v === 'string' || Array.isArray(v)
        ? [
            ...new Set(
              [v]
                .flat()
                .flatMap((x) => (typeof x === 'string' ? x.split(',') : [x]))
                .map((x) => (typeof x === 'string' ? x.trim() : x))
                .filter((x) => x !== ''),
            ),
          ]
        : v,
    z.array(item).min(1).max(20),
  );
/** A blank query value, including whitespace only (`?priceMax=%20`). */
const isBlank = (v: unknown) => typeof v === 'string' && v.trim() === '';
/** BCP 47 language tag as stored on editions: `en`, `ur`, `pa-Arab`, `en-GB`. */
const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const paisa = z.coerce.number().int().min(0).max(100_000_000);

/**
 * Query string of GET /api/v1/works. Page numbers (not cursors) so category pages have stable, crawlable
 * `?page=N` URLs; depth is capped because categories hold at most a few thousand works.
 */
export const listQuerySchema = z.preprocess(
  // An empty value (`?priceMax=`, as a filter form with blank boxes sends) means "not set", not 0.
  (input) =>
    input && typeof input === 'object'
      ? Object.fromEntries(
          Object.entries(input).filter(([, v]) => !isBlank(v) && !(Array.isArray(v) && v.every(isBlank))),
        )
      : input,
  z
    .object({
      category: z
        .string()
        .regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/)
        .max(300)
        .optional(),
      author: z.string().regex(SLUG_PATTERN).max(120).optional(),
      language: list(z.string().regex(LANGUAGE)).optional(),
      format: list(z.enum(BOOK_FORMATS)).optional(),
      availability: list(z.enum(AVAILABILITY_FILTERS)).optional(),
      publisher: list(z.string().regex(SLUG_PATTERN).max(120)).optional(),
      /** Books by any of these authors (AUTHOR role): the listing's Author filter. `author` scopes an author's page. */
      authors: list(z.string().regex(SLUG_PATTERN).max(120)).optional(),
      priceMin: paisa.optional(),
      priceMax: paisa.optional(),
      /** Only editions on sale (a sale price below the normal one): the "High discounts" link. */
      sale: z.stringbool().optional(),
      /** Books rated this many stars and up on Goodreads (the rating staff type in, as the cards show it). */
      rating: z.coerce.number().int().min(1).max(4).optional(),
      /** Search text: title (English or Urdu), author, publisher or ISBN. */
      q: searchTextSchema.optional(),
      /** Defaults to relevance when searching, newest otherwise. */
      sort: z.enum(LIST_SORTS).optional(),
      page: z.coerce.number().int().min(1).max(500).default(1),
      pageSize: z.coerce.number().int().min(1).max(48).default(24),
      /** `facets=false` skips the filter counts (homepage shelves only need a few books). */
      facets: z.stringbool().default(true),
    })
    .refine((q) => q.priceMin == null || q.priceMax == null || q.priceMin <= q.priceMax, {
      message: 'priceMin must not be above priceMax',
      path: ['priceMin'],
    })
    .refine((q) => q.sort !== 'relevance' || q.q != null, {
      message: 'sort=relevance needs a search (q)',
      path: ['sort'],
    })
    .transform((q) => ({ ...q, sort: q.sort ?? (q.q ? ('relevance' as const) : ('newest' as const)) })),
);

export type ListQuery = z.infer<typeof listQuerySchema>;
