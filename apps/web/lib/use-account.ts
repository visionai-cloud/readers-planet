'use client';

import type { AccountProfile } from '@rp/shared/account';
import { useSyncExternalStore } from 'react';
import { accountSend } from './account-client';
import { notMerged, readGuestWishlist, stillShown, toggleGuestWishlist, writeGuestWishlist } from './guest-wishlist';

// Who is signed in, and which books are on their wishlist, shared by the header, the hearts on books and checkout.
// Store pages are the same for everyone (cached), so this is asked of the API in the browser, once per page load.
// A guest's wishlist is kept in their browser (guest-wishlist.ts) and taken into the account when they sign in.

export type AccountState =
  /** Not known: still asking (`checking`), or the API couldn't be reached (asked again on the next page load). */
  | { status: 'loading'; checking: boolean; profile: null; wishlist: ReadonlySet<string> }
  | { status: 'signed-out'; profile: null; wishlist: ReadonlySet<string> }
  | { status: 'signed-in'; profile: AccountProfile; wishlist: ReadonlySet<string> };

const EMPTY: ReadonlySet<string> = new Set();
const LOADING: AccountState = { status: 'loading', checking: true, profile: null, wishlist: EMPTY };
const signedOut = (): AccountState => ({ status: 'signed-out', profile: null, wishlist: new Set(readGuestWishlist()) });

let state: AccountState = LOADING;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const set = (next: AccountState) => {
  state = next;
  for (const l of listeners) l();
};

async function session() {
  const res = await fetch('/api/v1/session', { headers: { accept: 'application/json' }, cache: 'no-store' });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as { customer: AccountProfile | null; wishlist: string[] };
}

async function load() {
  try {
    let { customer, wishlist } = await session();
    if (!customer) return set(signedOut());
    // Books saved as a guest, in this browser: into the account, then off the browser. Only those sent are cleared:
    // a heart pressed meanwhile (kept in the browser while this loads) goes in on the next round.
    for (let round = 0; round < 3; round++) {
      const guest = readGuestWishlist();
      if (!guest.length) break;
      const merged = await accountSend('POST', 'wishlist/merge', { slugs: guest });
      if (!merged.ok) break;
      writeGuestWishlist(notMerged(readGuestWishlist(), guest));
      ({ customer, wishlist } = await session());
      if (!customer) return set(signedOut());
    }
    set({ status: 'signed-in', profile: customer, wishlist: new Set(wishlist) });
  } catch {
    // The API can't be reached: not known who is signed in (an account's page keeps what it was rendered with).
    // Hearts keep books in this browser meanwhile; it is asked again on the next page load.
    set({ status: 'loading', checking: false, profile: null, wishlist: new Set(readGuestWishlist()) });
  }
}

/** Asks the API again: after signing in or out, or a profile change. */
export function refreshAccount(): Promise<void> {
  loading = load();
  return loading;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (!loading) void refreshAccount();
  return () => listeners.delete(listener);
};

/** The signed-in customer (or not yet known: `loading` during server rendering and until the API answers). */
export function useAccount(): AccountState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => LOADING,
  );
}

/** The account as it stands, outside React. */
export const readAccount = () => state;

/**
 * Whether a heart waits: while the account is being asked for, a press can't tell whether the book is saved (it would
 * save it again rather than remove it). Once the API answers, or can't be reached, the heart works.
 */
export const heartWaits = (account: AccountState) => account.status === 'loading' && account.checking;

export type WishlistResult = { ok: true; guest: boolean } | { ok: false; message: string };

/**
 * Puts a book on the wishlist or takes it off, shown at once. Signed in, it is saved to the account, and undone if the
 * API refuses. Otherwise (a guest, or not known yet) it is kept in this browser, and taken into the account on sign-in.
 */
export async function setWishlisted(slug: string, on: boolean): Promise<WishlistResult> {
  if (state.status !== 'signed-in') {
    const { list, full } = toggleGuestWishlist(readGuestWishlist(), slug, on);
    if (full) {
      return {
        ok: false,
        message: 'Your wishlist on this device is full. Sign in to keep up to 200 books.',
      };
    }
    writeGuestWishlist(list);
    set({ ...state, profile: null, wishlist: new Set(list) } as AccountState);
    return { ok: true, guest: true };
  }
  const before = state;
  const wishlist = new Set(before.wishlist);
  if (on) wishlist.add(slug);
  else wishlist.delete(slug);
  const count = before.profile.wishlistCount + wishlist.size - before.wishlist.size;
  set({ ...before, wishlist, profile: { ...before.profile, wishlistCount: count } });
  const res = await accountSend(on ? 'PUT' : 'DELETE', `wishlist/${encodeURIComponent(slug)}`);
  if (res.ok) return { ok: true, guest: false };
  if (state.wishlist === wishlist) set(before);
  if (res.status === 401) void refreshAccount();
  return { ok: false, message: res.message };
}

/**
 * The guest wishlist page asked for these books, and the shop still shows some: hidden or removed ones drop off the
 * browser's list, so they stop counting. Nothing changes for a signed-in customer.
 */
export function keepShownOnly(asked: string[], shown: string[]) {
  if (state.status === 'signed-in') return;
  const list = readGuestWishlist();
  const kept = stillShown(list, asked, shown);
  if (kept.length === list.length) return;
  writeGuestWishlist(kept);
  set({ ...state, profile: null, wishlist: new Set(kept) } as AccountState);
}
