'use client';

import { usePathname } from 'next/navigation';
import { hasTrail } from '@/lib/chrome';
import { cn } from '@/lib/utils';
import { SearchBox } from './search-box';

/**
 * The search under the header, on every page but the home page (the hero has it). Phones: a row of its own that scrolls
 * away with the page. Desktop: at the right, on the line of the page's breadcrumb where there is one (so it takes no
 * height; Breadcrumbs keeps clear of it), else on a line of its own. No z-index on phones: the search opens there as a
 * full screen, which has to rise above the sticky header, not stay in a layer under it. A page with a search box of its
 * own (`data-own-search`: nothing found, no such page) hides this one, in globals.css.
 */
export function HeaderSearch() {
  const pathname = usePathname();
  if (pathname === '/') return null;
  return (
    <div
      data-header-search
      className={cn('relative mx-auto max-w-[1280px] px-4 pt-3 lg:z-10 lg:px-8', hasTrail(pathname) && 'lg:pt-0')}
    >
      <SearchBox
        className={cn('lg:w-[380px]', hasTrail(pathname) ? 'lg:absolute lg:top-3.5 lg:right-8' : 'lg:ml-auto')}
      />
    </div>
  );
}
