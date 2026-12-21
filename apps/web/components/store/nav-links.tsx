'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LinkPending } from '@/components/store/link-pending';
import { navRow } from '@/lib/categories';
import { categoryHref, SALE_HREF } from '@/lib/routes';
import { cn } from '@/lib/utils';

/** `wideOnly`: shown on wide screens only, so the row never wraps. */
type NavLink = { label: string; wideOnly?: boolean } & ({ path: string } | { href: string });

/**
 * The desktop nav row's links: the top departments (navRow: always the one the shopper is in), then `links`. The
 * section the shopper is in is marked with a marigold underline (aria-current), and High discounts, in red, closes the
 * row.
 */
export function NavLinks({ departments, links }: { departments: { name: string; path: string }[]; links: NavLink[] }) {
  const pathname = usePathname();
  return (
    <>
      {[...navRow(departments, pathname), ...links].map((l) => {
        const href = 'path' in l ? categoryHref(l.path) : l.href;
        const current = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'relative py-3 whitespace-nowrap hover:underline',
              current && 'border-b-[3px] border-marigold pb-[9px] font-bold',
              l.wideOnly && 'hidden xl:block',
            )}
          >
            {l.label}
            <LinkPending />
          </Link>
        );
      })}
      <Link href={SALE_HREF} className="relative py-3 whitespace-nowrap text-bad hover:underline">
        High discounts
        <LinkPending />
      </Link>
    </>
  );
}
