'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Text cut to four lines (an author's bio: three) with Read more, so a long description doesn't push the editions
 * down (design: m-product.html, m-author.html). The button shows only when the text is longer than that. Desktop
 * shows it all.
 */
export function ReadMore({ children, lines = 4 }: { children: ReactNode; lines?: 3 | 4 }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (el) setLong(el.scrollHeight > el.clientHeight + 1);
  }, []);
  return (
    <div className="flex flex-col items-start gap-1">
      <div
        id={id}
        ref={box}
        className={cn(
          'flex max-w-[68ch] flex-col gap-3 leading-relaxed break-words text-ink-2',
          !open && (lines === 3 ? 'max-lg:line-clamp-3' : 'max-lg:line-clamp-4'),
        )}
      >
        {children}
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-11 items-center font-bold underline underline-offset-2 lg:hidden"
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
}
