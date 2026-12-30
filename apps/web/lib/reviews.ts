import { reviewsQuerySchema, type ReviewSort, type ReviewsQuery, type ReviewSummary } from '@rp/shared/reviews';
import type { SearchParams } from './listing';
import { bookHref } from './routes';

// Customers' reviews on the store: how stars, counts and dates read, and the addresses of a book's reviews.

/** A rating as stars, for the admin's lists: `★★★★☆`. Screen readers get starWords instead. */
export const starText = (rating: number) => '★'.repeat(rating) + '☆'.repeat(5 - rating);
/** How much of five drawn stars is filled: 4.3 → `86%`. Screen readers get starWords instead. */
export const starsWidth = (rating: number) => `${Math.round(rating * 20)}%`;
/** `4 out of 5 stars`. */
export const starWords = (rating: number) => `${rating} out of 5 stars`;

/** Each number of stars (5 first) as a whole percentage of the reviews, for the bars. */
export const starShares = ({ count, stars }: ReviewSummary) =>
  stars.map((n) => (count ? Math.round((n / count) * 100) : 0));

const number = new Intl.NumberFormat('en');
/** `1 review`, `1,250 reviews`. */
export const reviewCount = (n: number) => `${number.format(n)} ${n === 1 ? 'review' : 'reviews'}`;

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** `6 Dec 2026`, from the API's YYYY-MM-DD (already Pakistan's day). */
export const reviewDay = (date: string) => DAY.format(new Date(`${date}T00:00:00Z`));

/** A book's reviews page, with a sort and page other than the first (newest first, page 1) in its address. */
export function reviewsHref(slug: string, { sort, page }: { sort?: ReviewSort; page?: number } = {}): string {
  const params = new URLSearchParams();
  if (sort && sort !== 'newest') params.set('sort', sort);
  if (page && page > 1) params.set('page', String(page));
  const query = params.toString();
  return `${bookHref(slug)}/reviews${query ? `?${query}` : ''}`;
}

/** Where a customer writes (or changes) their review of a book. */
export const writeReviewHref = (slug: string) => `${bookHref(slug)}/review`;

/** The reviews page's sort and page from its address; anything else falls back to newest first, page 1. */
export function parseReviewsQuery(params: SearchParams): ReviewsQuery {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const sort = reviewsQuerySchema.shape.sort.safeParse(one(params.sort));
  const page = reviewsQuerySchema.shape.page.safeParse(one(params.page));
  return { sort: sort.success ? sort.data : 'newest', page: page.success ? page.data : 1 };
}
