import { describe, expect, it } from 'vitest';
import { goodreadsStars } from './rating';

describe('goodreadsStars (the stars a Goodreads average draws)', () => {
  it('fills whole stars rounded down, so a card never shows more stars than its rating filter step', () => {
    expect(goodreadsStars(440)).toBe('★★★★☆');
    // 3.60 and 3.99 are not 4 stars: "4 stars and up" leaves them out, and so do their stars.
    expect(goodreadsStars(360)).toBe('★★★☆☆');
    expect(goodreadsStars(399)).toBe('★★★☆☆');
    expect(goodreadsStars(500)).toBe('★★★★★');
    expect(goodreadsStars(0)).toBe('☆☆☆☆☆');
  });
});
