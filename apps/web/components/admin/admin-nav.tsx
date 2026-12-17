'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/admin', label: 'Home' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/books', label: 'Books and editions' },
  { href: '/admin/categories', label: 'Categories' },
  { href: '/admin/authors', label: 'Authors' },
  { href: '/admin/publishers', label: 'Publishers' },
  { href: '/admin/delivery-zones', label: 'Delivery zones' },
  { href: '/admin/bank-accounts', label: 'Bank accounts' },
];

/** The admin's sections; the current one is marked for screen readers and by its underline. */
export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin">
      <ul className="flex flex-wrap gap-1">
        {LINKS.map(({ href, label }) => {
          const current = href === '/admin' ? path === href : path === href || path.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ink-2 underline-offset-[6px] hover:bg-soft aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-marigold aria-[current=page]:decoration-[3px]"
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
