import type { ReactNode } from 'react';
import { boundOnRight } from '@/lib/edition';

/** A cover (`children`, a BookCover) as a book standing at an angle, its spine on the side its language is bound. */
export function StandingBook({ languageCode, children }: { languageCode: string; children: ReactNode }) {
  return (
    <div className="standing-book w-full" data-bound={boundOnRight(languageCode) ? 'right' : 'left'}>
      <div className="relative">
        {children}
        <span aria-hidden className="standing-book-spine" />
      </div>
    </div>
  );
}
