'use client';

import { useState, type ReactNode } from 'react';

/**
 * A filter that folds under its name (native details). `open` is how it starts: after that the shopper decides, so
 * taking off the last choice inside doesn't fold it shut under their hand.
 */
export function Fold({ open, className, children }: { open: boolean; className?: string; children: ReactNode }) {
  const [initially] = useState(open);
  return (
    <details open={initially} className={className}>
      {children}
    </details>
  );
}
