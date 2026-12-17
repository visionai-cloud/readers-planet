import { describe, expect, it } from 'vitest';
import { hasBackBar } from './phone-chrome';

describe('hasBackBar', () => {
  it('is true for the pages that draw their own phone bar, and no others', () => {
    for (const p of ['/books/atomic-habits', '/authors/james-clear', '/cart', '/checkout', '/track', '/print']) {
      expect(hasBackBar(p)).toBe(true);
    }
    for (const p of ['/', '/books', '/categories/fiction', '/orders/12', '/search', '/cart/x']) {
      expect(hasBackBar(p)).toBe(false);
    }
  });
});
