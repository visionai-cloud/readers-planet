'use client';

import { useEffect } from 'react';

/**
 * Says a bar is fixed at the foot of the phone screen (a book's buy bar, the cart's and checkout's totals), so the
 * floating WhatsApp button moves up above it (components/store/whatsapp-button.tsx).
 */
export function useBuybar(shown: boolean) {
  useEffect(() => {
    document.documentElement.toggleAttribute('data-buybar', shown);
    return () => document.documentElement.removeAttribute('data-buybar');
  }, [shown]);
}
