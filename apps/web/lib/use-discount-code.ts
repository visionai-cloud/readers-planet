'use client';

import { normalizeCode } from '@rp/shared/coupons';
import { useCallback, useSyncExternalStore } from 'react';

// The discount code typed in the cart or at checkout, shared by both and by every tab, beside the cart in the browser.

const KEY = 'rp.code.v1';
const listeners = new Set<() => void>();
// Storage can be blocked (private windows, some in-app browsers): the code then lasts only this page view.
let fallback = '';
const read = () => {
  try {
    return window.localStorage.getItem(KEY) ?? '';
  } catch {
    return fallback;
  }
};
const write = (code: string) => {
  fallback = code;
  try {
    if (code) window.localStorage.setItem(KEY, code);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* kept in memory instead */
  }
  for (const l of listeners) l();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};

/** The saved code (null when there is none, and during server rendering), and a way to set or clear it. */
export function useDiscountCode() {
  const code = useSyncExternalStore(subscribe, read, () => '');
  const setCode = useCallback((next: string | null) => write(next ? normalizeCode(next) : ''), []);
  return { code: code || null, setCode };
}
