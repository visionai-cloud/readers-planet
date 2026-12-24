import { describe, expect, it } from 'vitest';
import { adminReviewsApiPath, adminReviewsHref, parseAdminReviewsQuery } from './admin-reviews';

describe('the admin reviews address', () => {
  it('reads the list and page, falling back to the reviews waiting to be checked', () => {
    expect(parseAdminReviewsQuery({})).toEqual({ view: 'pending', page: 1 });
    expect(parseAdminReviewsQuery({ view: 'low', page: '2' })).toEqual({ view: 'low', page: 2 });
    expect(parseAdminReviewsQuery({ view: 'all', page: 'x' })).toEqual({ view: 'pending', page: 1 });
  });

  it('leaves the defaults out of links, and asks the API for the same list', () => {
    expect(adminReviewsHref({ view: 'pending', page: 1 })).toBe('/admin/reviews');
    expect(adminReviewsHref({ view: 'rejected', page: 3 })).toBe('/admin/reviews?view=rejected&page=3');
    expect(adminReviewsApiPath({ view: 'published', page: 1 })).toBe('v1/admin/reviews?view=published');
  });
});
