import { describe, expect, it } from 'vitest';
import {
  parseReviewsQuery,
  reviewCount,
  reviewDay,
  reviewsHref,
  starShares,
  starsWidth,
  starText,
  starWords,
  writeReviewHref,
} from './reviews';

describe('stars', () => {
  it('show a rating, and say it in words for screen readers', () => {
    expect(starText(4)).toBe('★★★★☆');
    expect(starText(1)).toBe('★☆☆☆☆');
    expect(starWords(4)).toBe('4 out of 5 stars');
    expect(starWords(1)).toBe('1 out of 5 stars');
  });

  it('give each number of stars its share of the reviews, for the bars', () => {
    expect(starShares({ count: 4, average: 4.3, stars: [2, 1, 1, 0, 0] })).toEqual([50, 25, 25, 0, 0]);
    expect(starShares({ count: 0, average: null, stars: [0, 0, 0, 0, 0] })).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("the reviews' words and addresses", () => {
  it('count and date them', () => {
    expect(reviewCount(1)).toBe('1 review');
    expect(reviewCount(1250)).toBe('1,250 reviews');
    expect(reviewDay('2026-12-06')).toBe('6 Dec 2026');
  });

  it("lead to a book's reviews, keeping a sort and page other than the first, and to writing one", () => {
    expect(reviewsHref('atomic-habits')).toBe('/books/atomic-habits/reviews');
    expect(reviewsHref('atomic-habits', { sort: 'newest', page: 1 })).toBe('/books/atomic-habits/reviews');
    expect(reviewsHref('atomic-habits', { sort: 'lowest', page: 2 })).toBe(
      '/books/atomic-habits/reviews?sort=lowest&page=2',
    );
    expect(writeReviewHref('atomic-habits')).toBe('/books/atomic-habits/review');
  });

  it('read the sort and page from the address, falling back on anything else', () => {
    expect(parseReviewsQuery({ sort: 'highest', page: '3' })).toEqual({ sort: 'highest', page: 3 });
    expect(parseReviewsQuery({ sort: 'helpful', page: '-1' })).toEqual({ sort: 'newest', page: 1 });
    expect(parseReviewsQuery({ sort: ['lowest', 'highest'] })).toEqual({ sort: 'newest', page: 1 });
  });
});

describe('starsWidth (how much of five drawn stars is filled)', () => {
  it('fills whole stars wholly, and the last one as far as the rating goes', () => {
    expect(starsWidth(5)).toBe('100%');
    expect(starsWidth(3)).toBe('60%');
    expect(starsWidth(4.3)).toBe('86%');
    expect(starsWidth(0)).toBe('0%');
  });
});
