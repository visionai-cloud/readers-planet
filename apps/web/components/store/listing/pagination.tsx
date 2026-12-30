import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { pageHref, pageItems, pagesFrom, type Listing } from '@/lib/listing';
import { cn } from '@/lib/utils';

const BOX = 'relative inline-flex h-11 min-w-11 items-center justify-center rounded-full px-3 font-bold tabular-nums';
const ARROW = 'border border-line-strong/60 px-0';

/**
 * Page links under a listing: an arrow back, numbers with gaps, an arrow on. Nothing when there is one page. After Show more
 * books (`upto=N`) it is on page N, and its links show one page each.
 */
export function Pagination({
  basePath,
  listing,
  pageCount,
}: {
  basePath: string;
  listing: Listing;
  pageCount: number;
}) {
  if (pageCount <= 1) return null;
  const page = pagesFrom(listing);
  const href = (p: number) => pageHref(basePath, listing, p);
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-2">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" aria-label="Previous" className={cn(BOX, ARROW, 'hover:bg-brand-soft')}>
          <ChevronLeftIcon aria-hidden className="size-5" />
          <LinkPending />
        </Link>
      ) : (
        <span aria-hidden className={cn(BOX, ARROW, 'opacity-40')}>
          <ChevronLeftIcon className="size-5" />
        </span>
      )}
      <ol className="flex flex-wrap items-center gap-2">
        {pageItems(page, pageCount).map((item, i) =>
          item === 'gap' ? (
            <li key={`gap-${i}`} aria-hidden className="px-1 text-ink-3">
              …
            </li>
          ) : (
            <li key={item}>
              <Link
                href={href(item)}
                aria-current={item === page ? 'page' : undefined}
                aria-label={`Page ${item}`}
                className={cn(BOX, item === page ? 'bg-brand text-surface' : 'hover:bg-brand-soft')}
              >
                {item}
                <LinkPending />
              </Link>
            </li>
          ),
        )}
      </ol>
      {page < pageCount ? (
        <Link href={href(page + 1)} rel="next" aria-label="Next" className={cn(BOX, ARROW, 'hover:bg-brand-soft')}>
          <ChevronRightIcon aria-hidden className="size-5" />
          <LinkPending />
        </Link>
      ) : (
        <span aria-hidden className={cn(BOX, ARROW, 'opacity-40')}>
          <ChevronRightIcon className="size-5" />
        </span>
      )}
    </nav>
  );
}
