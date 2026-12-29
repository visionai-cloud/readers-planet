import type { CategoryNode } from '@rp/shared/catalog';
import { headerLinks } from '@/lib/header-links';
import { AccountLink, TrackLink, WishlistLink } from './account-links';
import { CartLink } from './cart-link';
import { CategoryMenu } from './category-menu';
import { HeaderSearch } from './header-search';
import { Logo } from './logo';
import { MegaMenu } from './mega-menu';
import { NavLinks } from './nav-links';

/**
 * The site header: one row that stays in reach while scrolling. Phones: Menu, the logo and the cart. Desktop: the logo,
 * Categories (the mega menu) and the busiest ways in, then Track your order, the account, the wishlist and the cart.
 * The search sits just under it, or in the hero on the home page (header-search.tsx).
 */
export function SiteHeader({ categories, print }: { categories: CategoryNode[]; print: boolean }) {
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-2.5 px-4 lg:h-[76px] lg:gap-6 lg:px-8">
          <div className="lg:hidden">
            <CategoryMenu categories={categories} print={print} />
          </div>
          <Logo className="flex-1 lg:flex-none" />
          <nav
            aria-label="Categories"
            className="hidden items-center gap-5 text-[15px] font-semibold lg:flex xl:gap-[26px]"
          >
            <MegaMenu categories={categories} />
            <NavLinks links={headerLinks(categories, { print })} />
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <div className="hidden gap-2.5 lg:flex">
              <TrackLink />
              <AccountLink />
              <WishlistLink />
            </div>
            <CartLink />
          </div>
        </div>
      </header>
      <HeaderSearch />
    </>
  );
}
