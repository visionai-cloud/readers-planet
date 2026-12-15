// Request schemas for the catalog API. Server-side only (it imports zod); storefront components use catalog.ts.
import { z } from 'zod';
import { AVAILABILITY_FILTERS, BOOK_FORMATS, LIST_SORTS, SLUG_PATTERN } from './catalog';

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
