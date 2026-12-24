import { describe, expect, it } from 'vitest';
import { hasBackBar, hasOwnChrome } from './chrome';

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

describe('hasOwnChrome', () => {
  it('is true for the checkout alone, which has its own quiet header and footer', () => {
    expect(hasOwnChrome('/checkout')).toBe(true);
    for (const p of ['/', '/cart', '/checkout/x', '/orders/12', '/track']) expect(hasOwnChrome(p)).toBe(false);
  });
});
