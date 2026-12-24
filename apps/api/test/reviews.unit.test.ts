import { describe, expect, it } from 'vitest';
import { summarise } from '../src/reviews/reviews';

describe("summarise (a book's stars, for its reviews section)", () => {
  it('counts each number of stars, 5 first, and averages them to one decimal place', () => {
    expect(
      summarise([
        { rating: 5, n: 3 },
        { rating: 4, n: 1 },
        { rating: 1, n: 1 },
      ]),
    ).toEqual({ count: 5, average: 4, stars: [3, 1, 0, 0, 1] });
    expect(
      summarise([
        { rating: 4, n: 2 },
        { rating: 5, n: 1 },
      ]).average,
    ).toBe(4.3);
  });

  it('has no average without reviews', () => {
    expect(summarise([])).toEqual({ count: 0, average: null, stars: [0, 0, 0, 0, 0] });
  });
});
