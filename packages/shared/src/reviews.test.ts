import { describe, expect, it } from 'vitest';
import {
  adminReviewsQuerySchema,
  reviewInputSchema,
  reviewReplySchema,
  reviewerName,
  reviewsQuerySchema,
} from './reviews';

const message = (input: unknown) => reviewInputSchema.safeParse(input).error?.issues[0]?.message;

describe('reviewInputSchema', () => {
  it('takes 1 to 5 stars, a title and words, trimmed, a blank being none', () => {
    expect(reviewInputSchema.parse({ rating: 5, title: ' Practical, not preachy ', body: '  ' })).toEqual({
      rating: 5,
      title: 'Practical, not preachy',
      body: null,
    });
    expect(reviewInputSchema.parse({ rating: 3 })).toEqual({ rating: 3 });
  });

  it('says what is wrong in words a customer can act on', () => {
    for (const rating of [0, 6, 4.5, '5', undefined]) expect(message({ rating })).toBe('Choose from 1 to 5 stars');
    expect(message({ rating: 5, title: 'x'.repeat(101) })).toBe('Keep the title to 100 characters');
    expect(message({ rating: 5, body: 'x'.repeat(2001) })).toBe('Keep your review to 2,000 characters');
    expect(reviewInputSchema.safeParse({ rating: 5, verified: true }).success).toBe(false);
  });
});

describe("the review lists' queries", () => {
  it("sort the store's list newest first unless asked, a page at a time", () => {
    expect(reviewsQuerySchema.parse({})).toEqual({ sort: 'newest', page: 1 });
    expect(reviewsQuerySchema.parse({ sort: 'lowest', page: '3' })).toEqual({ sort: 'lowest', page: 3 });
    expect(reviewsQuerySchema.safeParse({ sort: 'helpful' }).success).toBe(false);
  });

  it('open the admin on the reviews waiting to be checked', () => {
    expect(adminReviewsQuerySchema.parse({})).toEqual({ view: 'pending', page: 1 });
    for (const view of ['low', 'published', 'rejected'])
      expect(adminReviewsQuerySchema.parse({ view }).view).toBe(view);
    expect(adminReviewsQuerySchema.safeParse({ view: 'all' }).success).toBe(false);
  });
});

describe('reviewReplySchema', () => {
  it("takes the shop's reply, a blank one taking it away", () => {
    expect(reviewReplySchema.parse({ reply: ' Sorry about the cover: we have sent a new copy. ' })).toEqual({
      reply: 'Sorry about the cover: we have sent a new copy.',
    });
    expect(reviewReplySchema.parse({ reply: ' ' })).toEqual({ reply: null });
    expect(reviewReplySchema.safeParse({ reply: 'x'.repeat(1001) }).error?.issues[0]?.message).toBe(
      'Keep the reply to 1,000 characters',
    );
  });
});

describe('reviewerName (shown with a review: never the full name)', () => {
  it('is the first name, with a capital, in any script', () => {
    expect(reviewerName('Ayesha Khan')).toBe('Ayesha');
    expect(reviewerName('  ali  raza ')).toBe('Ali');
    expect(reviewerName('عائشہ خان')).toBe('عائشہ');
    expect(reviewerName(' ')).toBe('A customer');
  });
});
