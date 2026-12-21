'use client';

import type { AccountProfile } from '@rp/shared/account';
import { useSyncExternalStore } from 'react';
import { accountSend } from './account-client';

// Who is signed in, and which books are on their wishlist, shared by the header, the hearts on books and checkout.
// Store pages are the same for everyone (cached), so this is asked of the API in the browser, once per page load.

export type AccountState =
  | { status: 'loading'; profile: null; wishlist: ReadonlySet<string> }
  | { status: 'signed-out'; profile: null; wishlist: ReadonlySet<string> }
  | { status: 'signed-in'; profile: AccountProfile; wishlist: ReadonlySet<string> };

const EMPTY: ReadonlySet<string> = new Set();
const LOADING: AccountState = { status: 'loading', profile: null, wishlist: EMPTY };
const SIGNED_OUT: AccountState = { status: 'signed-out', profile: null, wishlist: EMPTY };

let state: AccountState = LOADING;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const set = (next: AccountState) => {
  state = next;
  for (const l of listeners) l();
};

async function load() {
  try {
    const res = await fetch('/api/v1/session', { headers: { accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const { customer, wishlist } = (await res.json()) as { customer: AccountProfile | null; wishlist: string[] };
    set(customer ? { status: 'signed-in', profile: customer, wishlist: new Set(wishlist) } : SIGNED_OUT);
  } catch {
    // The API can't be reached: shown as signed out, and asked again on the next page load.
    set(SIGNED_OUT);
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

/**
 * Puts a book on the wishlist or takes it off, shown at once and undone if the API refuses. The answer says why it
 * failed, for a toast.
 */
export async function setWishlisted(slug: string, on: boolean): Promise<{ ok: true } | { ok: false; message: string }> {
  if (state.status !== 'signed-in') return { ok: false, message: 'Sign in to keep a wishlist.' };
  const before = state;
  const wishlist = new Set(before.wishlist);
  if (on) wishlist.add(slug);
  else wishlist.delete(slug);
  const count = before.profile.wishlistCount + wishlist.size - before.wishlist.size;
  set({ ...before, wishlist, profile: { ...before.profile, wishlistCount: count } });
  const res = await accountSend(on ? 'PUT' : 'DELETE', `wishlist/${encodeURIComponent(slug)}`);
  if (res.ok) return { ok: true };
  if (state.wishlist === wishlist) set(before);
  if (res.status === 401) void refreshAccount();
  return { ok: false, message: res.message };
}
