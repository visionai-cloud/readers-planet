import { describe, expect, it } from 'vitest';
import {
  GUEST_WISHLIST_COOKIE,
  guestWishlistCookie,
  notMerged,
  parseGuestWishlist,
  stillShown,
  toggleGuestWishlist,
} from './guest-wishlist';

describe('parseGuestWishlist', () => {
  it('reads the books in the cookie, newest first, once each, ignoring anything that isn’t a book address', () => {
    expect(parseGuestWishlist('dune.atomic-habits.dune.Bad%20One.x..')).toEqual(['dune', 'atomic-habits', 'x']);
    expect(parseGuestWishlist(undefined)).toEqual([]);
    expect(parseGuestWishlist('')).toEqual([]);
  });

  it('keeps at most 50', () => {
    const many = Array.from({ length: 60 }, (_, i) => `book-${i}`).join('.');
    expect(parseGuestWishlist(many)).toHaveLength(50);
  });
});

describe('toggleGuestWishlist', () => {
  it('puts a book first, or takes it off', () => {
    expect(toggleGuestWishlist(['dune'], 'ikigai', true)).toEqual({ list: ['ikigai', 'dune'], full: false });
    expect(toggleGuestWishlist(['ikigai', 'dune'], 'ikigai', true)).toEqual({ list: ['ikigai', 'dune'], full: false });
    expect(toggleGuestWishlist(['ikigai', 'dune'], 'ikigai', false)).toEqual({ list: ['dune'], full: false });
  });

  it('says when there’s no more room, rather than drop an older book', () => {
    const fifty = Array.from({ length: 50 }, (_, i) => `book-${i}`);
    expect(toggleGuestWishlist(fifty, 'one-more', true)).toEqual({ list: fifty, full: true });
  });
});

describe('guestWishlistCookie', () => {
  it('keeps the list for a year on the whole site, and clears it when empty', () => {
    expect(guestWishlistCookie(['ikigai', 'dune'], false)).toBe(
      `${GUEST_WISHLIST_COOKIE}=ikigai.dune; Path=/; Max-Age=31536000; SameSite=Lax`,
    );
    expect(guestWishlistCookie(['dune'], true)).toMatch(/; Secure$/);
    expect(guestWishlistCookie([], false)).toBe(`${GUEST_WISHLIST_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
  });
});

describe('after signing in, and on the wishlist page', () => {
  it('clears only the books taken into the account: one saved meanwhile stays, to be taken in next', () => {
    expect(notMerged(['new-one', 'dune', 'ikigai'], ['dune', 'ikigai'])).toEqual(['new-one']);
  });

  it('keeps only books the shop still shows, in their order', () => {
    const asked = ['gone', 'dune', 'hidden', 'ikigai'];
    expect(stillShown(asked, asked, ['ikigai', 'dune'])).toEqual(['dune', 'ikigai']);
    // Saved since the page asked: not dropped for not being on it.
    expect(stillShown(['new', ...asked], asked, ['dune'])).toEqual(['new', 'dune']);
  });
});
