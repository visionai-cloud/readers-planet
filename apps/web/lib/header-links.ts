import type { CategoryNode } from '@rp/shared/catalog';
import { booksHref, categoryHref, PRINT_HREF, SALE_HREF } from './routes';

/** The department the header links to by name. */
const URDU = 'urdu-books';

export interface HeaderLink {
  label: string;
  href: string;
}

/**
 * The desktop header's links, after Categories: the ways in that shoppers ask for most. Every department is under
 * Categories (mega-menu.tsx).
 */
export function headerLinks(departments: Pick<CategoryNode, 'path'>[], { print }: { print: boolean }): HeaderLink[] {
  const urdu = departments.some((d) => d.path === URDU);
  return [
    { label: 'New releases', href: booksHref() },
    { label: 'Bestsellers', href: booksHref({ sort: 'bestselling' }) },
    { label: 'Urdu books', href: urdu ? categoryHref(URDU) : booksHref({ language: ['ur'] }) },
    ...(print ? [{ label: 'Print on demand', href: PRINT_HREF }] : []),
    { label: 'Sale', href: SALE_HREF },
  ];
}

/** Whether the shopper is in the section a link leads to. All books and its sorted or filtered lists share one path. */
export const isCurrentLink = (href: string, pathname: string) =>
  !href.startsWith('/books') && (pathname === href || pathname.startsWith(`${href}/`));
