// Customers' reviews, shared by the API and the web app: what a review takes, how its lists are asked for, and the
// shapes the API answers with. Only customers who bought a book and received it can review it; staff check each review
// before it shows on the store.
import { z } from 'zod';
import type { BookFormat } from './catalog';

export const REVIEW_SORTS = ['newest', 'highest', 'lowest'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];
export const REVIEW_STATUSES = ['PENDING', 'PUBLISHED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
/** The admin's lists: waiting to be checked; published with a low rating and no reply yet; published; rejected. */
export const REVIEW_VIEWS = ['pending', 'low', 'published', 'rejected'] as const;
export type ReviewView = (typeof REVIEW_VIEWS)[number];

/** A published review with this many stars or fewer, and no reply, is in the admin's Low ratings list. */
export const LOW_RATING = 2;
export const REVIEWS_PAGE_SIZE = 10;
export const MAX_REVIEW_TITLE = 100;
export const MAX_REVIEW_BODY = 2000;
export const MAX_REVIEW_REPLY = 1000;

const STARS_MESSAGE = 'Choose from 1 to 5 stars';
/** Optional text: trimmed, and a blank value means "none" (stored as null). */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .transform((v) => (v ? v : null))
    .optional();

/** PUT /api/v1/account/reviews/:slug: a customer's review of a book they received. */
export const reviewInputSchema = z
  .object({
    rating: z.number({ error: STARS_MESSAGE }).int(STARS_MESSAGE).min(1, STARS_MESSAGE).max(5, STARS_MESSAGE),
    title: optionalText(MAX_REVIEW_TITLE, 'Keep the title to 100 characters'),
    body: optionalText(MAX_REVIEW_BODY, 'Keep your review to 2,000 characters'),
  })
  .strict();
export type ReviewInput = z.infer<typeof reviewInputSchema>;

/** GET /api/v1/works/:slug/reviews: a book's published reviews, newest first unless asked, 10 a page. */
export const reviewsQuerySchema = z.object({
  sort: z.enum(REVIEW_SORTS).default('newest'),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type ReviewsQuery = z.infer<typeof reviewsQuerySchema>;

/** GET /api/v1/admin/reviews: one of the admin's lists, oldest waiting first, 20 a page. */
export const adminReviewsQuerySchema = z.object({
  view: z.enum(REVIEW_VIEWS).default('pending'),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type AdminReviewsQuery = z.infer<typeof adminReviewsQuerySchema>;

/** PUT /api/v1/admin/reviews/:id/reply: the shop's reply under a review; blank takes it away. */
export const reviewReplySchema = z
  .object({
    reply: z
      .string()
      .trim()
      .max(MAX_REVIEW_REPLY, 'Keep the reply to 1,000 characters')
      .nullable()
      .transform((v) => (v ? v : null)),
  })
  .strict();

/** The name a review shows: the reviewer's first name, never the whole of it. */
export function reviewerName(customerName: string): string {
  const first = customerName.trim().split(/\s+/)[0] ?? '';
  return first ? first[0]!.toLocaleUpperCase('en') + first.slice(1) : 'A customer';
}

// Answers.

export interface ReviewSummary {
  count: number;
  /** One decimal place (4.3); null without reviews. */
  average: number | null;
  /** How many reviews give 5, 4, 3, 2 and 1 stars, in that order. */
  stars: [number, number, number, number, number];
}

/** A published review, as the store shows it. */
export interface PublicReview {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  /** The reviewer's first name, and the city the book was delivered to. */
  name: string;
  city: string;
  /** The edition they bought. */
  edition: { format: BookFormat; languageCode: string };
  /** YYYY-MM-DD, in Pakistan. */
  date: string;
  reply: string | null;
}

/** GET /api/v1/works/:slug/reviews. */
export interface WorkReviews {
  summary: ReviewSummary;
  items: PublicReview[];
  sort: ReviewSort;
  page: number;
  pageCount: number;
}

/** A customer's own review, whatever its state. */
export interface MyReview {
  work: { slug: string; title: string };
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  /** YYYY-MM-DD, in Pakistan. */
  date: string;
  reply: string | null;
}

/**
 * GET /api/v1/account/reviews/:slug: the book, whether they can review it (`problem` says why not: they haven't bought
 * it, or it hasn't reached them yet), and their review if they wrote one.
 */
export interface ReviewEligibility {
  work: { slug: string; title: string };
  problem: 'NOT_BOUGHT' | 'NOT_DELIVERED' | null;
  review: MyReview | null;
}

/** A review in the admin's lists. */
export interface AdminReview {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: ReviewStatus;
  reply: string | null;
  /** YYYY-MM-DD, in Pakistan. */
  date: string;
  work: { id: string; slug: string; title: string };
  edition: { format: BookFormat; languageCode: string };
  /** As on the order: the full name and the city it went to. */
  customer: { name: string; city: string };
  /** The order that made them a verified buyer (its page in the admin is by id). */
  order: { id: string; number: number };
}

/** GET /api/v1/admin/reviews: one list, and how many reviews each list has. */
export interface AdminReviewList {
  items: AdminReview[];
  total: number;
  page: number;
  pageCount: number;
  counts: Record<ReviewView, number>;
}
