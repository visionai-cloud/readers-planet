'use client';

import { CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';

interface Toast {
  id: number;
  text: string;
  /** Whether it confirms something (a check mark) or explains why it didn't happen. */
  done: boolean;
  /** A link, or a button that does something here (Undo). */
  action?: { label: string; href: string } | { label: string; onClick: () => void };
}

// One toast at a time, shared by every component: a newer one replaces the last.
let current: Toast | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
let paused = false;
/** Long enough to read and reach its link; held while the pointer or focus is on it. */
const shownFor = (t: Toast) => (t.action ? 6000 : 3500);
const hideLater = () => {
  clearTimeout(timer);
  if (!current || paused) return;
  timer = setTimeout(() => {
    current = null;
    emit();
  }, shownFor(current));
};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a short message at the foot of the screen for a few seconds, with an optional link. */
export function showToast(toast: Omit<Toast, 'id'>) {
  current = { ...toast, id: nextId++ };
  emit();
  hideLater();
}

/** A toast's button (Undo): does its thing, and the toast goes, its job done. */
function runAction(toast: Toast) {
  if (toast.action && 'onClick' in toast.action) toast.action.onClick();
  if (current?.id === toast.id) {
    current = null;
    paused = false;
    clearTimeout(timer);
    emit();
  }
}

const ACTION = 'inline-flex min-h-11 shrink-0 items-center font-extrabold text-marigold-light hover:underline';

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Where toasts appear (once, in the store layout). A polite live region, so screen readers hear them too. */
export function Toaster() {
  const toast = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(92px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-[400px] justify-center lg:bottom-24"
    >
      {toast && (
        <div
          key={toast.id}
          onPointerEnter={() => {
            paused = true;
            clearTimeout(timer);
          }}
          onPointerLeave={() => {
            paused = false;
            hideLater();
          }}
          onFocus={() => {
            paused = true;
            clearTimeout(timer);
          }}
          onBlur={() => {
            paused = false;
            hideLater();
          }}
          className="pointer-events-auto flex w-full animate-in items-center gap-3 rounded-xl bg-ink px-3.5 py-3 text-[15px] text-surface duration-300 ease-spring fade-in slide-in-from-bottom-5 motion-reduce:animate-none"
        >
          {toast.done && <CheckIcon aria-hidden className="size-[18px] shrink-0" strokeWidth={2.6} />}
          <span className="min-w-0 flex-1">{toast.text}</span>
          {toast.action &&
            ('href' in toast.action ? (
              <Link href={toast.action.href} className={ACTION}>
                {toast.action.label}
              </Link>
            ) : (
              <button type="button" data-toast-action onClick={() => runAction(toast)} className={ACTION}>
                {toast.action.label}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
