'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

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

/**
 * Moving focus to the first field marked invalid after a refused save: call the function it returns where the errors
 * are set (`setErrors(found); focusFirstError()`). Focus moves once React has drawn those errors (an effect after
 * that render), so it lands on a field that is invalid now, not one left over from the last try, and never later.
 */
export function useFocusFirstError(form: RefObject<HTMLFormElement | null>) {
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (asked) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [asked, form]);
  return useCallback(() => setAsked((n) => n + 1), []);
}
