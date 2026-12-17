import { ChevronLeftIcon, SearchIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CartLink } from '@/components/store/cart-link';

/**
 * Phones, on pages with their own bar (a book, the cart, checkout, tracking, an author): back, the page's name, and
 * search and the cart unless the page says otherwise (design: store.js header({ title })). Desktop keeps the full
 * header.
 */
export function BackBar({
  title,
  backHref,
  backLabel,
  tools = true,
  end,
}: {
  title: ReactNode;
  backHref: string;
  backLabel: string;
  /** Search and the cart; checkout leaves them out. */
  tools?: boolean;
  /** Something else at the end of the bar (checkout: Secure). */
  end?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-1 border-b border-line bg-surface p-1 lg:hidden">
      <Link
        href={backHref}
        className="inline-flex size-12 shrink-0 items-center justify-center rounded-[10px] hover:bg-soft active:scale-[.97]"
      >
        <ChevronLeftIcon aria-hidden className="size-6" />
        <span className="sr-only">Back to {backLabel}</span>
      </Link>
      <p className="min-w-0 flex-1 truncate text-[17px] font-bold">{title}</p>
      {tools && (
        <>
          <Link
            href="/search"
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-[10px] hover:bg-soft active:scale-[.97]"
          >
            <SearchIcon aria-hidden className="size-[22px]" strokeWidth={2.2} />
            <span className="sr-only">Search</span>
          </Link>
          <CartLink />
        </>
      )}
      {end}
    </div>
  );
}
