import { GUEST_WISHLIST_MAX } from '@rp/shared/account';
import { SLUG_PATTERN } from '@rp/shared/catalog';

// A guest's wishlist: the books they saved before signing in, kept in their browser in a small cookie (book addresses,
// newest first, joined with dots), so the wishlist page can show them at once. Signing in takes them into the account.

export const GUEST_WISHLIST_COOKIE = 'rp-wishlist';
const YEAR = 365 * 24 * 60 * 60;

/** The books in the cookie: valid book addresses only, once each, at most 50. */
export function parseGuestWishlist(value: string | undefined | null): string[] {
  const slugs = (value ?? '').split('.').filter((s) => SLUG_PATTERN.test(s));
  return [...new Set(slugs)].slice(0, GUEST_WISHLIST_MAX);
}

/** The list with a book put first (`on`) or taken off. Full: the book isn't added, and nothing older is dropped. */
export function toggleGuestWishlist(list: string[], slug: string, on: boolean): { list: string[]; full: boolean } {
  if (!on) return { list: list.filter((s) => s !== slug), full: false };
  if (list.includes(slug)) return { list, full: false };
  if (list.length >= GUEST_WISHLIST_MAX) return { list, full: true };
  return { list: [slug, ...list], full: false };
}

/** What stays in the browser after `merged` went into the account: a book saved meanwhile waits for the next merge. */
export const notMerged = (list: string[], merged: string[]) => list.filter((s) => !merged.includes(s));

/**
 * The list without the books the shop no longer shows: those a page `asked` for and didn't get (`shown`). A book saved
 * since then stays.
 */
export const stillShown = (list: string[], asked: string[], shown: string[]) =>
  list.filter((s) => shown.includes(s) || !asked.includes(s));

/** The Set-Cookie value (for document.cookie) keeping `list` for a year, or clearing the cookie when it is empty. */
export function guestWishlistCookie(list: string[], secure: boolean): string {
  const value = list.length ? `${list.join('.')}; Path=/; Max-Age=${YEAR}` : '; Path=/; Max-Age=0';
  return `${GUEST_WISHLIST_COOKIE}=${value}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/** In the browser: the guest's list, and saving it. */
export function readGuestWishlist(): string[] {
  const match = document.cookie.match(new RegExp(`(?:^|; )${GUEST_WISHLIST_COOKIE}=([^;]*)`));
  return parseGuestWishlist(match?.[1]);
}

export function writeGuestWishlist(list: string[]) {
  document.cookie = guestWishlistCookie(list, window.location.protocol === 'https:');
}
