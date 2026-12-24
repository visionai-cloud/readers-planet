import type { AdminDirectory, DirectoryQuery } from '@rp/shared/catalog-admin';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { inputClass } from '@/components/forms/fields';
import { buttonVariants } from '@/components/ui/button';
import { directoryHref } from '@/lib/admin-taxonomy';

export interface Column<T> {
  header: string;
  cell: (item: T) => ReactNode;
  numeric?: boolean;
}

/**
 * A searchable, paged list of people or publishers: a search box, how many match, a table whose first column links to
 * each one's editor, and the pages.
 */
export function Directory<T extends { id: string; name: string }>({
  base,
  query,
  list,
  noun,
  placeholder,
  columns,
  editHref,
  keep = {},
  filters,
  emptyFiltered,
}: {
  base: string;
  query: DirectoryQuery;
  /** Other filters the address carries, kept when searching (the people list's `missing`). */
  keep?: Record<string, string | undefined>;
  /** Links that narrow the list, above it. */
  filters?: ReactNode;
  /** What an empty list says when those links narrowed it (no search typed). */
  emptyFiltered?: string;
  list: AdminDirectory<T>;
  noun: [one: string, many: string];
  placeholder: string;
  columns: Column<T>[];
  editHref: (id: string) => string;
}) {
  return (
    <>
      {filters}
      <form method="get" action={base} className="flex flex-wrap items-end gap-3" role="search">
        {Object.entries(keep).map(([name, value]) =>
          value ? <input key={name} type="hidden" name={name} value={value} /> : null,
        )}
        <div className="flex min-w-[min(100%,320px)] flex-1 flex-col gap-1.5">
          <label htmlFor="q" className="text-sm font-bold">
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder={placeholder}
            maxLength={100}
            className={inputClass}
          />
        </div>
        <button type="submit" className={buttonVariants({ variant: 'dark' })}>
          Search
        </button>
        {query.q && (
          <Link
            href={directoryHref(base, { ...query, q: undefined, page: 1 })}
            className={buttonVariants({ variant: 'link' })}
          >
            Clear
          </Link>
        )}
      </form>

      <p className="text-sm text-ink-3" role="status">
        {list.total === 1 ? `1 ${noun[0]}` : `${list.total.toLocaleString('en')} ${noun[1]}`}
        {query.q ? ` matching “${query.q}”` : ''}
      </p>

      {list.items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-6">
          <p className="font-semibold">
            {list.total > 0
              ? 'Nothing on this page.'
              : query.q
                ? `No ${noun[1]} match this search.`
                : emptyFiltered && Object.values(keep).some(Boolean)
                  ? emptyFiltered
                  : `No ${noun[1]} yet. They’re added from a book’s editor, or by importing a spreadsheet.`}
          </p>
          {(list.total > 0 || query.q || Object.values(keep).some(Boolean)) && (
            <Link href={base} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Show them all
            </Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-ink-3">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Name</th>
                {columns.map((c) => (
                  <th key={c.header} className={`px-4 py-2.5 font-semibold ${c.numeric ? 'text-right' : ''}`}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.items.map((item) => (
                <tr key={item.id} className="border-t border-line first:border-t-0">
                  <th scope="row" className="px-4 py-3 text-left font-normal">
                    <Link href={editHref(item.id)} className="font-semibold hover:underline">
                      {item.name}
                    </Link>
                  </th>
                  {columns.map((c) => (
                    <td key={c.header} className={`px-4 py-3 ${c.numeric ? 'text-right tabular-nums' : ''}`}>
                      {c.cell(item)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {list.pageCount > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-3">
          {list.page > 1 && (
            <Link
              href={directoryHref(base, { ...query, page: list.page - 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Previous
            </Link>
          )}
          <span className="text-sm text-ink-2">
            Page {list.page} of {list.pageCount}
          </span>
          {list.page < list.pageCount && (
            <Link
              href={directoryHref(base, { ...query, page: list.page + 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
