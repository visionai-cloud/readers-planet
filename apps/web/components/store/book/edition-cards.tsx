import { formatPKR } from '@rp/shared';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import type { EditionRow } from '@/lib/book';
import { STOCK_DOT, stockStatus } from '@/lib/stock';
import { cn } from '@/lib/utils';

/** More editions than this fold away under "Show N more", the one on the page always among those shown. */
const SHOWN = 4;

/**
 * The same book in its other formats, languages and from other publishers, each a card with its price and stock, the
 * one on the page marked. Nothing for a book with one edition: the page already says what it is.
 */
export function EditionCards({ rows, className }: { rows: EditionRow[]; className?: string }) {
  if (rows.length < 2) return null;
  const at = rows.findIndex((r) => r.current);
  const shown = at < SHOWN ? rows.slice(0, SHOWN) : [...rows.slice(0, SHOWN - 1), rows[at]!];
  const rest = rows.filter((r) => !shown.includes(r));
  return (
    <nav aria-labelledby="editions" className={className}>
      <h2 id="editions" className="mb-2 text-[15.5px] font-bold">
        Editions
      </h2>
      <Cards rows={shown} />
      {rest.length > 0 && (
        <details className="group/more">
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold text-brand underline underline-offset-4 group-open/more:hidden [&::-webkit-details-marker]:hidden">
            Show {rest.length} more {rest.length === 1 ? 'edition' : 'editions'}
          </summary>
          <div className="pt-2.5">
            <Cards rows={rest} />
          </div>
        </details>
      )}
    </nav>
  );
}

const Cards = ({ rows }: { rows: EditionRow[] }) => (
  <ul className="grid gap-2.5 sm:grid-cols-2">
    {rows.map((r) => {
      const stock = stockStatus(r.availability);
      const by = [r.publisher, r.translator && `tr. ${r.translator}`, r.year].filter(Boolean).join(', ');
      return (
        <li key={r.id}>
          <Link
            href={r.href}
            scroll={false}
            replace
            aria-current={r.current ? 'true' : undefined}
            className={cn(
              'relative grid h-full min-h-16 grid-cols-[minmax(0,1fr)_auto] content-start items-baseline gap-x-4 gap-y-0.5 rounded-[14px] border-[1.5px] px-4 pt-2.5 pb-[11px]',
              r.current
                ? 'border-brand bg-soft shadow-[inset_0_0_0_1px_var(--color-brand)]'
                : 'border-line-strong bg-surface hover:bg-soft',
            )}
          >
            <strong className="font-bold">
              {r.label}
              {r.titleUr && (
                <span
                  lang="ur"
                  dir="rtl"
                  className="block text-left font-urdu text-[15px] leading-[1.8] font-medium text-brand"
                >
                  {r.titleUr}
                </span>
              )}
            </strong>
            <span className="tabular-nums">{formatPKR(r.price.pricePaisa)}</span>
            {by && <span className="col-span-2 text-sm text-ink-3">{by}</span>}
            <span className="col-span-2 flex items-center gap-2 text-sm text-ink-3">
              <span aria-hidden className={cn('size-2 shrink-0 rounded-full', STOCK_DOT[stock.tone])} />
              {stock.label}
            </span>
            <LinkPending />
          </Link>
        </li>
      );
    })}
  </ul>
);
