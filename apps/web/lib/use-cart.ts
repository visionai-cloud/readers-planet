'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { readCart, type CartItem } from './cart';

const KEY = 'rp.cart.v1';
const listeners = new Set<() => void>();

// Storage can be blocked (private windows, some in-app browsers): the cart then lasts only this page view.
let fallback = '[]';
const read = () => {
  try {
    return window.localStorage.getItem(KEY) ?? '[]';
  } catch {
    return fallback;
  }
};
const write = (raw: string) => {
  fallback = raw;
  try {
    window.localStorage.setItem(KEY, raw);
  } catch {
    /* kept in memory instead */
  }
  for (const l of listeners) l();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Another tab changed the cart.
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};

/**
 * The cart, shared by every component and tab. Empty during server rendering and hydration (`ready` false), then the
 * saved cart.
 */
export function useCart() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const cart = useMemo(() => readCart(raw), [raw]);
  return {
    cart,
    ready: raw !== null,
    update: (change: (cart: CartItem[]) => CartItem[]) => write(JSON.stringify(change(readCart(read())))),
  };
}
