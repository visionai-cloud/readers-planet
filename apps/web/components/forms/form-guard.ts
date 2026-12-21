'use client';

import { useEffect, type RefObject } from 'react';

export const DISCARD_QUESTION = 'Discard your unsaved changes?';

/**
 * While a form has unsaved changes, asks before they are lost: closing or reloading the tab (the browser's own
 * prompt), and following a link inside the admin, which navigates without unloading the page.
 */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // Capture phase, before Next's Link: a prevented click is one Link leaves alone.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab keeps this one
      if (!window.confirm(DISCARD_QUESTION)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);
}

/** Frames to look for the invalid field before giving up (about a sixth of a second). */
const FOCUS_FRAMES = 10;

/**
 * After a refused save, moves focus to the first field marked invalid, once it has rendered. After an awaited
 * request React may draw the errors a frame or two later than the next one, so it keeps looking for a few frames.
 */
export function focusFirstError(form: RefObject<HTMLFormElement | null>, framesLeft = FOCUS_FRAMES) {
  requestAnimationFrame(() => {
    const field = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field) field.focus();
    else if (framesLeft > 1) focusFirstError(form, framesLeft - 1);
  });
}
