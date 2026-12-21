'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * False in the server's HTML and until the page's script has taken over, then true. For a form whose fields would
 * otherwise go into the address bar as a plain GET if submitted before then (a form handled only by script).
 */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
