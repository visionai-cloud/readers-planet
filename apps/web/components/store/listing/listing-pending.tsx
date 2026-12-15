'use client';

import { createContext, use, useTransition, type ReactNode, type TransitionStartFunction } from 'react';
import { cn } from '@/lib/utils';

const Pending = createContext<{ pending: boolean; startTransition: TransitionStartFunction } | null>(null);

/** Shares one navigation transition between a listing's forms and its results, so results can show it's updating. */
export function ListingPendingProvider({ children }: { children: ReactNode }) {
  const [pending, startTransition] = useTransition();
  return <Pending value={{ pending, startTransition }}>{children}</Pending>;
}

/** The listing's transition; a transition of its own outside a provider. */
export function useListingTransition() {
  const own = useTransition();
  return use(Pending) ?? { pending: own[0], startTransition: own[1] };
}

/** The results: dimmed and marked busy while a filter or sort change loads (slow networks show the old books). */
export function ListingResults({ children, className }: { children: ReactNode; className?: string }) {
  const { pending } = useListingTransition();
  return (
    <div
      aria-busy={pending}
      data-pending={pending || undefined}
      className={cn('transition-opacity duration-200 data-pending:opacity-50 data-pending:delay-150', className)}
    >
      {children}
    </div>
  );
}
