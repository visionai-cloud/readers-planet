import { formatPakistaniMobile } from '@rp/shared';
import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { categoryHref } from '@/lib/routes';
import { WHATSAPP_GREETING, whatsappHref } from '@/lib/store';
import { CategoryMenu } from './category-menu';
import { CartLink } from './cart-link';
import { Logo } from './logo';
import { SearchBox } from './search-box';

/** The ink strip above the header: how to pay, and how to reach us when a number is configured. */
export function StoreStrip({ whatsapp }: { whatsapp: string | null }) {
  return (
    <div className="bg-ink text-[13px] text-paper">
      <div className="mx-auto flex max-w-[1280px] flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-2 lg:px-8 lg:py-[9px]">
        <span>Cash on delivery across Pakistan</span>
        {whatsapp && (
          <a
            href={whatsappHref(whatsapp, WHATSAPP_GREETING)}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden font-semibold text-marigold hover:underline sm:inline"
          >
            WhatsApp {formatPakistaniMobile(whatsapp)}
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * The site header. Phones: menu, logo, then search on its own row, sticky while scrolling. Desktop: logo and a wide
 * search and the cart, then a row of top categories. Sign in joins it with customer accounts.
 */
export function SiteHeader({ categories }: { categories: CategoryNode[] }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface lg:static">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-10 px-1 pt-1.5 lg:px-8 lg:py-5">
        <div className="lg:hidden">
          <CategoryMenu categories={categories} variant="icon" />
        </div>
        <Logo className="flex-1 lg:flex-none" />
        <SearchBox className="order-last w-full basis-full px-3 pt-1.5 pb-3 lg:order-none lg:max-w-[680px] lg:flex-1 lg:basis-auto lg:p-0" />
        <div className="lg:ml-auto">
          <CartLink />
        </div>
      </div>
      <nav aria-label="Categories" className="hidden border-t border-line lg:block">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-[26px] px-8 text-[15px] font-medium">
          <CategoryMenu categories={categories} variant="text" />
          {categories.map((c) => (
            <Link key={c.path} href={categoryHref(c.path)} className="relative py-3 hover:underline">
              {c.name}
              <LinkPending />
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
