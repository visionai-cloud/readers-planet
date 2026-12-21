import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { pageHref, pageItems, pagesFrom, type Listing } from '@/lib/listing';
import { cn } from '@/lib/utils';

const BOX = 'relative inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-3 tabular-nums';

/**
 * Page links under a listing: Previous, numbers with gaps, Next. Nothing when there is one page. After Show more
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
        <Link
          href={href(page - 1)}
          rel="prev"
          className={cn(BOX, 'border-[1.5px] border-ink font-semibold hover:bg-soft')}
        >
          Previous
          <LinkPending />
        </Link>
      ) : (
        <span aria-disabled className={cn(BOX, 'border border-line-strong text-ink-3')}>
          Previous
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
                className={cn(BOX, item === page ? 'bg-ink font-bold text-paper' : 'border border-input hover:bg-soft')}
              >
                {item}
                <LinkPending />
              </Link>
            </li>
          ),
        )}
      </ol>
      {page < pageCount ? (
        <Link
          href={href(page + 1)}
          rel="next"
          className={cn(BOX, 'border-[1.5px] border-ink font-semibold hover:bg-soft')}
        >
          Next
          <LinkPending />
        </Link>
      ) : (
        <span aria-disabled className={cn(BOX, 'border border-line-strong text-ink-3')}>
          Next
        </span>
      )}
    </nav>
  );
}
