import { formatPakistaniMobile } from '@rp/shared';
import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { PRINT_HREF, REQUEST_BOOK_HREF } from '@/lib/routes';
import { WHATSAPP_GREETING, whatsappHref } from '@/lib/store';
import { AccountLink, WishlistLink } from './account-links';
import { CartLink } from './cart-link';
import { CategoryMenu } from './category-menu';
import { Logo } from './logo';
import { MegaMenu } from './mega-menu';
import { NavLinks } from './nav-links';
import { SearchBox } from './search-box';

/**
 * The ink strip above the header: how to pay, then the shopper's errands. Phones: Track order. Desktop: Track your
 * order, Request a book, Help (once a help page is published) and the WhatsApp number (once configured).
 */
export function StoreStrip({ whatsapp, help }: { whatsapp: string | null; help: string | null }) {
  return (
    <div className="bg-ink text-[13px] text-on-dark">
      <div className="mx-auto flex max-w-[1280px] flex-wrap justify-between gap-x-6 gap-y-2 px-4 py-2 lg:px-8 lg:py-[9px]">
        <span>Cash on delivery across Pakistan</span>
        <Link
          href="/track"
          className="-my-2 inline-flex min-h-9 items-center font-semibold text-marigold-light hover:underline lg:hidden"
        >
          Track order
        </Link>
        <div className="hidden flex-wrap gap-x-6 gap-y-2 lg:flex [&_a]:hover:underline">
          <Link href="/track">Track your order</Link>
          <Link href={REQUEST_BOOK_HREF}>Request a book</Link>
          {help && <Link href={help}>Help</Link>}
          {whatsapp && (
            <a href={whatsappHref(whatsapp, WHATSAPP_GREETING)} target="_blank" rel="noopener noreferrer">
              WhatsApp {formatPakistaniMobile(whatsapp)}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The site header. Phones: Menu, the logo, Sign in (or Account) and Cart, with search on its own row; sticky while
 * scrolling. Desktop: logo, a wide search, Sign in (or the customer's name), Wishlist and the cart, then a row of the
 * top categories, Print on demand and High discounts.
 */
export function SiteHeader({ categories, print }: { categories: CategoryNode[]; print: boolean }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface lg:static">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-0.5 px-1 pt-1.5 lg:gap-x-10 lg:gap-y-4 lg:px-8 lg:py-5">
        <div className="lg:hidden">
          <CategoryMenu categories={categories} print={print} />
        </div>
        <Logo className="flex-1 lg:flex-none" />
        <SearchBox className="order-last w-full basis-full px-3 pt-1.5 pb-3 lg:order-none lg:max-w-[680px] lg:flex-[1_1_420px] lg:p-0" />
        <div className="flex items-center lg:ml-auto lg:gap-4">
          <AccountLink />
          <div className="hidden lg:block">
            <WishlistLink />
          </div>
          <CartLink />
        </div>
      </div>
      <nav aria-label="Categories" className="relative hidden border-t border-line lg:block">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-[26px] px-8 text-[15px] font-medium">
          <MegaMenu categories={categories} />
          <NavLinks
            departments={categories.map((c) => ({ name: c.name, path: c.path }))}
            links={print ? [{ label: 'Print on demand', href: PRINT_HREF }] : []}
          />
        </div>
      </nav>
    </header>
  );
}
