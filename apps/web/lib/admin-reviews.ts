import { adminReviewsQuerySchema, type AdminReviewsQuery } from '@rp/shared/reviews';
import type { SearchParams } from './listing';

// The admin's reviews page: its address (which list, which page) and the API request for it.

export const REVIEWS_PATH = '/admin/reviews';

/** The list and page from the address; anything else falls back to the reviews waiting to be checked, page 1. */
export function parseAdminReviewsQuery(params: SearchParams): AdminReviewsQuery {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const view = adminReviewsQuerySchema.shape.view.safeParse(one(params.view));
  const page = adminReviewsQuerySchema.shape.page.safeParse(one(params.page));
  return { view: view.success ? view.data : 'pending', page: page.success ? page.data : 1 };
}

function query({ view, page }: AdminReviewsQuery): string {
  const params = new URLSearchParams();
  if (view !== 'pending') params.set('view', view);
  if (page > 1) params.set('page', String(page));
  const s = params.toString();
  return s ? `?${s}` : '';
}

export const adminReviewsHref = (q: AdminReviewsQuery) => REVIEWS_PATH + query(q);
export const adminReviewsApiPath = (q: AdminReviewsQuery) => 'v1/admin/reviews' + query(q);
