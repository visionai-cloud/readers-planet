import { describe, expect, it } from 'vitest';
import { hasBackBar, hasOwnChrome, hasTrail } from './chrome';

describe('hasBackBar', () => {
  it('is true for the pages that draw their own phone bar, and no others', () => {
    for (const p of [
      '/books/atomic-habits',
      '/books/atomic-habits/reviews',
      '/books/atomic-habits/review',
      '/authors/james-clear',
      '/cart',
      '/checkout',
      '/track',
      '/print',
    ]) {
      expect(hasBackBar(p)).toBe(true);
    }
    for (const p of [
      '/',
      '/books',
      '/books/atomic-habits/other',
      '/categories/fiction',
      '/orders/12',
      '/search',
      '/cart/x',
    ]) {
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

describe('hasTrail', () => {
  it('is true for the pages that start with a breadcrumb: the search shares its line', () => {
    for (const p of [
      '/books',
      '/books/atomic-habits',
      '/books/atomic-habits/reviews',
      '/authors',
      '/authors/james-clear',
      '/categories',
      '/categories/fiction/classics',
      '/delivery',
      '/help/returns',
      '/search',
    ]) {
      expect(hasTrail(p)).toBe(true);
    }
  });

  it('is false for the rest, where the search would cover what the page starts with', () => {
    for (const p of [
      '/',
      '/books/atomic-habits/review',
      '/cart',
      '/print',
      '/print/jobs/12',
      '/request-a-book',
      '/account/orders',
      '/sign-in',
      '/no-such-page',
      '/searching',
    ]) {
      expect(hasTrail(p)).toBe(false);
    }
  });
});
