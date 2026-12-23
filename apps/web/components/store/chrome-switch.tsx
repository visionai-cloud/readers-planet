'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { hasOwnChrome } from '@/lib/chrome';

/** The store's header or footer (`children`), or the checkout's own quiet one (`checkout`) on the checkout. */
export function ChromeSwitch({ children, checkout }: { children: ReactNode; checkout: ReactNode }) {
  return hasOwnChrome(usePathname()) ? checkout : children;
}
