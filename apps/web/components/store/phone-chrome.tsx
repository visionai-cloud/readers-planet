'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { hasBackBar } from '@/lib/chrome';

/**
 * The strip and the full header, left out on phones on pages with their own back bar (design: m-product.html,
 * m-cart.html, m-checkout.html, m-track.html, m-author.html).
 * `display: contents`, so the header inside stays sticky against the page.
 */
export function PhoneChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <div className={hasBackBar(pathname) ? 'contents max-lg:hidden' : 'contents'}>{children}</div>;
}
