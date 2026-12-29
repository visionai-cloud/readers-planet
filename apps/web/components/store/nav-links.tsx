'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LinkPending } from '@/components/store/link-pending';
import { isCurrentLink, type HeaderLink } from '@/lib/header-links';
import { cn } from '@/lib/utils';

/**
 * The desktop header's links (lib/header-links.ts). The section the shopper is in is underlined and marked for screen
 * readers. On narrower desktops the last ones step aside so the row never wraps: they are in the footer too.
 */
export function NavLinks({ links }: { links: HeaderLink[] }) {
  const pathname = usePathname();
  return links.map((l, i) => {
    const current = isCurrentLink(l.href, pathname);
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-current={current ? 'page' : undefined}
        className={cn(
          'relative py-2.5 whitespace-nowrap decoration-2 underline-offset-[6px] hover:underline',
          current && 'underline decoration-brand',
          i >= 3 && 'hidden xl:block',
        )}
      >
        {l.label}
        <LinkPending />
      </Link>
    );
  });
}
