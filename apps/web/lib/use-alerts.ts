'use client';

import type { AccountAlert, AlertInput } from '@rp/shared/alerts';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { accountSend } from './account-client';

// The signed-in customer's alerts, asked for once per page however many buttons show them (a book page has its
// edition's and its author's), and kept in step as buttons set and stop them.

export interface AlertsState {
  status: 'idle' | 'loading' | 'ready' | 'failed';
  alerts: AccountAlert[];
}

const IDLE: AlertsState = { status: 'idle', alerts: [] };
let state: AlertsState = IDLE;
const listeners = new Set<() => void>();
const emit = (next: AlertsState) => {
  state = next;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

async function load() {
  if (state.status === 'loading' || state.status === 'ready') return;
  emit({ ...state, status: 'loading' });
  try {
    const res = await fetch('/api/v1/account/alerts', { headers: { accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`alerts: ${res.status}`);
    emit({ status: 'ready', alerts: ((await res.json()) as { alerts: AccountAlert[] }).alerts });
  } catch {
    emit({ status: 'failed', alerts: [] });
  }
}

/** The alerts (asked for once the customer is known to be signed in), and setting and stopping one. */
export function useAlerts(signedIn: boolean) {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => IDLE,
  );
  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn]);
  const add = useCallback(async (input: AlertInput) => {
    const res = await accountSend<AccountAlert>('POST', 'alerts', input);
    if (res.ok) emit({ status: 'ready', alerts: [res.data, ...state.alerts.filter((a) => a.id !== res.data.id)] });
    return res;
  }, []);
  const stop = useCallback(async (id: string) => {
    const res = await accountSend('DELETE', `alerts/${id}`);
    if (res.ok) emit({ ...state, alerts: state.alerts.filter((a) => a.id !== id) });
    return res;
  }, []);
  return { ...current, add, stop };
}
