'use client';

import { useEffect, useId, useRef, useState } from 'react';

/** A review's words, cut to a card's height with Read more when they run longer. */
export function ClampedText({ children }: { children: string }) {
  const id = useId();
  const box = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (el) setLong(el.scrollHeight > el.clientHeight + 1);
  }, []);
  return (
    <>
      <p id={id} ref={box} className={open ? 'whitespace-pre-line' : 'line-clamp-7 whitespace-pre-line'}>
        {children}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-11 items-center text-base font-bold underline underline-offset-4"
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </>
  );
}
