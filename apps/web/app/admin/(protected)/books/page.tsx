import { formatPKR } from '@rp/shared';
import type { AdminWorkList } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { inputClass } from '@/components/admin/fields';
import { EditionStatus } from '@/components/admin/books/edition-status';
import { buttonVariants } from '@/components/ui/button';
import { bookEditHref, booksApiPath, booksHref, parseBooksQuery } from '@/lib/admin-books';
import { adminGet } from '@/lib/admin-session';
import { editionLabel } from '@/lib/edition';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Books and editions' };

const STATUS = [
  { value: 'all', label: 'Shown and hidden' },
  { value: 'active', label: 'Shown on the store' },
  { value: 'hidden', label: 'Hidden' },
];
const STOCK = [
  { value: 'any', label: 'Any stock' },
  { value: 'low', label: 'Low (1–5 left)' },
  { value: 'out', label: 'Out of stock' },
];

/** Every book, hidden ones included, newest first, with each edition's price, stock and state. */
export default async function BooksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseBooksQuery(await searchParams);
  const list = await adminGet<AdminWorkList>(booksApiPath(query));
  const filtered = Boolean(query.q) || query.status !== 'all' || query.stock !== 'any';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-3xl font-bold text-balance">Books and editions</h1>
          <p className="text-ink-2">
            A book is the work itself; each edition is a language, format or publisher you stock and sell.
          </p>
        </div>
        <Link href="/admin/books/new" className={buttonVariants()}>
          Add a book
        </Link>
      </div>

      <form method="get" action="/admin/books" className="flex flex-wrap items-end gap-3" role="search">
        <div className="flex min-w-[min(100%,320px)] flex-1 flex-col gap-1.5">
          <label htmlFor="q" className="text-sm font-bold">
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Title, author or ISBN…"
            maxLength={100}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="status" className="text-sm font-bold">
            Shown
          </label>
          <select id="status" name="status" defaultValue={query.status} className={inputClass}>
            {STATUS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="stock" className="text-sm font-bold">
            Stock
          </label>
          <select id="stock" name="stock" defaultValue={query.stock} className={inputClass}>
            {STOCK.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={buttonVariants({ variant: 'dark' })}>
          Search
        </button>
        {filtered && (
          <Link href="/admin/books" className={buttonVariants({ variant: 'link' })}>
            Clear
          </Link>
        )}
      </form>

      <p className="text-sm text-ink-3" role="status">
        {list.total === 1 ? '1 book' : `${list.total.toLocaleString('en')} books`}
        {query.q ? ` matching “${query.q}”` : ''}
      </p>

      {list.items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-6">
          <p className="font-semibold">
            {list.total > 0
              ? 'No books on this page.'
              : filtered
                ? 'No books match this search.'
                : 'No books yet. Add the first one.'}
          </p>
          {list.total > 0 ? (
            <Link
              href={booksHref({ ...query, page: 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Go to the first page
            </Link>
          ) : filtered ? (
            <Link href="/admin/books" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Show every book
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-ink-3">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Book / edition</th>
                <th className="hidden px-3 py-2.5 font-semibold md:table-cell">ISBN</th>
                <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                <th className="hidden px-3 py-2.5 text-right font-semibold sm:table-cell">Stock</th>
                <th className="px-3 py-2.5 font-semibold sm:px-4">State</th>
              </tr>
            </thead>
            {list.items.map((work) => (
              <tbody key={work.id} className="border-b border-line last:border-b-0">
                <tr className="bg-soft/60">
                  <th scope="rowgroup" colSpan={5} className="px-4 py-3 text-left font-normal">
                    <Link href={bookEditHref(work.id)} className="font-serif text-base font-bold hover:underline">
                      {work.title}
                    </Link>
                    {work.titleUr && (
                      <span lang="ur" dir="rtl" className="ml-3 font-urdu text-ink-2">
                        {work.titleUr}
                      </span>
                    )}
                    <span className="block text-ink-3">
                      {[
                        work.authors.map((a) => a.name).join(', ') || 'No author yet',
                        work.editions.length === 1 ? '1 edition' : `${work.editions.length} editions`,
                        work.isActive ? null : 'Hidden from the store',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </th>
                </tr>
                {work.editions.map((e) => (
                  <tr key={e.id} className="border-t border-line">
                    <td className="py-2.5 pr-3 pl-6 sm:pl-8">
                      {editionLabel(e.format, e.languageCode) || 'Edition'}
                      {e.isDefault && work.editions.length > 1 && <span className="text-ink-3"> (default)</span>}
                    </td>
                    <td className="hidden px-3 py-2.5 tabular-nums md:table-cell">{e.isbn13 ?? '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {e.salePricePaisa != null ? (
                        <>
                          <span className="font-semibold">{formatPKR(e.salePricePaisa)}</span>{' '}
                          <s className="text-faint">{formatPKR(e.pricePaisa)}</s>
                        </>
                      ) : (
                        formatPKR(e.pricePaisa)
                      )}
                    </td>
                    <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{e.stockQty}</td>
                    <td className="px-3 py-2.5 sm:px-4">
                      <EditionStatus edition={e} />
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}

      {list.pageCount > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-3">
          {list.page > 1 && (
            <Link
              href={booksHref({ ...query, page: list.page - 1 })}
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
              href={booksHref({ ...query, page: list.page + 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
