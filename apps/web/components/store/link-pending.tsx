'use client';

import { useLinkStatus } from 'next/link';

/**
 * A bar under a link while the page it opens loads. Store pages render on request with no loading screen (it would
 * turn 404s into 200s), so this is the feedback on slow networks. Put it inside a `relative` <Link>.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      data-pending={pending || undefined}
      className="pointer-events-none absolute inset-x-1 bottom-0.5 h-0.5 rounded-full bg-current opacity-0 transition-opacity duration-200 data-pending:animate-pulse data-pending:opacity-100 data-pending:delay-150"
    />
  );
}
