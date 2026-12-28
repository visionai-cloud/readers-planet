import type { AdminCategory, AdminSupplierOption, AdminWorkList } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatPKR } from '@rp/shared';
import { Badge } from '@/components/admin/badge';
import { BOOK_BOX, BooksBulkBar, SelectAllBooks } from '@/components/admin/books/books-bulk';
import { StockInput } from '@/components/admin/books/stock-input';
import { inputClass } from '@/components/forms/fields';
import { BookCover } from '@/components/store/book-cover';
import { buttonVariants } from '@/components/ui/button';
import { bookEditHref, booksApiPath, booksHref, categoryLabel, editionBadge, parseBooksQuery } from '@/lib/admin-books';
import { adminGet } from '@/lib/admin-session';
import { formatLabel, languageName } from '@/lib/edition';
import type { SearchParams } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Books and editions' };

const STATUS = [
  { value: 'all', label: 'Shown and hidden' },
  { value: 'active', label: 'Shown on the store' },
  { value: 'hidden', label: 'Hidden' },
];
const FILTER = 'h-10 w-auto text-sm';
const STOCK = [
  { value: 'any', label: 'Any stock' },
  { value: 'low', label: 'Low (1–5 left)' },
  { value: 'out', label: 'Out of stock' },
];

/** Every book, hidden ones included, newest first, with each edition's price, stock and state. */
export default async function BooksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseBooksQuery(await searchParams);
  const [list, { categories }, { items: suppliers }] = await Promise.all([
    adminGet<AdminWorkList>(booksApiPath(query)),
    adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories'),
    adminGet<{ items: AdminSupplierOption[] }>('v1/admin/catalog/suppliers/options'),
  ]);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const categoryOptions = categories
    .map((c) => ({ value: c.id, label: categoryLabel(c, byId) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  // The page's books, for the bulk bar to keep its count in step when they change.
  const rows = list.items.map((w) => w.id).join(',');
  const filtered = Boolean(query.q) || query.status !== 'all' || query.stock !== 'any' || Boolean(query.supplier);

  const first = (list.page - 1) * list.pageSize + 1;
  const books = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'book' : 'books'}`;
  const shown =
    list.items.length === 0
      ? null
      : list.pageCount === 1
        ? books(list.total)
        : `Showing ${first.toLocaleString('en')}–${(first + list.items.length - 1).toLocaleString('en')} of ${books(list.total)}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[26px] leading-tight font-bold text-balance">Books and editions</h1>
          <p className="text-sm text-ink-2">
            A <strong>book</strong> is the work itself; each <strong>edition</strong> is a language, format or publisher
            you stock and sell.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/books/import" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Import from a spreadsheet
          </Link>
          <Link href="/admin/books/new" className={buttonVariants({ size: 'sm' })}>
            Add a book
          </Link>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface">
        <form
          method="get"
          action="/admin/books"
          className="flex flex-wrap items-center gap-2.5 border-b border-line p-3.5"
          role="search"
        >
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Title, author or ISBN"
            maxLength={100}
            className={cn(inputClass, 'h-10 min-w-[min(100%,280px)] flex-1 text-sm sm:max-w-[300px]')}
          />
          <label htmlFor="status" className="sr-only">
            Shown on the store
          </label>
          <select id="status" name="status" defaultValue={query.status} className={cn(inputClass, FILTER)}>
            {STATUS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label htmlFor="stock" className="sr-only">
            Stock
          </label>
          <select id="stock" name="stock" defaultValue={query.stock} className={cn(inputClass, FILTER)}>
            {STOCK.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label htmlFor="supplier" className="sr-only">
            Supplier
          </label>
          <select
            id="supplier"
            name="supplier"
            defaultValue={query.supplier ?? ''}
            className={cn(inputClass, FILTER, 'max-w-[14rem]')}
          >
            <option value="">Any supplier</option>
            <option value="none">No supplier yet</option>
            {suppliers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonVariants({ variant: 'dark', size: 'sm' })}>
            Search
          </button>
          {filtered && (
            <Link href="/admin/books" className={buttonVariants({ variant: 'link', size: 'sm' })}>
              Clear
            </Link>
          )}
        </form>

        {/* Outside the list, so what it did stays said when the list it changed comes back empty. */}
        <BooksBulkBar rows={rows} categories={categoryOptions} />
        {list.items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 p-6">
            <p className="font-semibold" role="status">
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
          <>
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="border-b border-line bg-soft/60 text-xs text-ink-2">
                  <tr>
                    <th className="w-10 py-2.5 pl-4">
                      <SelectAllBooks rows={rows} />
                    </th>
                    <th className="py-2.5 pr-3 pl-2 font-bold">Book / edition</th>
                    <th className="px-3 py-2.5 font-bold">Language, format</th>
                    <th className="px-3 py-2.5 font-bold">Publisher, supplier</th>
                    <th className="px-3 py-2.5 font-bold">ISBN</th>
                    <th className="px-3 py-2.5 text-right font-bold">Price</th>
                    <th className="px-3 py-2.5 text-right font-bold">Sale</th>
                    <th className="px-3 py-2.5 text-right font-bold">Stock</th>
                    <th className="py-2.5 pr-4 pl-3 font-bold">Status</th>
                  </tr>
                </thead>
                {list.items.map((work) => (
                  <tbody key={work.id} className="border-b border-line last:border-b-0">
                    <tr className="bg-soft/40">
                      <td className="py-2.5 pl-4 align-middle">
                        <input
                          type="checkbox"
                          name={BOOK_BOX}
                          value={work.id}
                          data-editions={work.editions.length}
                          aria-label={`Select ${work.title}`}
                          className="size-[18px] accent-ink"
                        />
                      </td>
                      <th scope="rowgroup" colSpan={8} className="py-2.5 pr-4 pl-2 text-left font-normal">
                        <div className="flex items-center gap-3">
                          <BookCover
                            slug={work.slug}
                            title={work.title}
                            titleUr={work.titleUr}
                            coverPath={work.coverPath}
                            sizes="30px"
                            bare
                            className="w-[30px] shrink-0 shadow-[0_1px_2px_rgb(0_0_0/0.15)]"
                          />
                          <div className="min-w-0">
                            <Link
                              href={bookEditHref(work.id)}
                              className="font-serif text-[15px] font-bold underline underline-offset-2 hover:decoration-2"
                            >
                              {work.title}
                            </Link>
                            {work.titleUr && (
                              <span lang="ur" dir="rtl" className="ml-2 font-urdu text-ink-2">
                                {work.titleUr}
                              </span>
                            )}
                            {work.authors.length > 0 && (
                              <span className="text-ink-2"> by {work.authors.map((a) => a.name).join(', ')}</span>
                            )}
                            <span className="block text-xs text-ink-3">
                              {[
                                work.editions.length === 1 ? '1 edition' : `${work.editions.length} editions`,
                                work.category ? work.category.join(' › ') : 'No category yet',
                                work.isActive ? null : 'Hidden from the store',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </div>
                        </div>
                      </th>
                    </tr>
                    {work.editions.map((e) => {
                      const label = `${languageName(e.languageCode)}, ${formatLabel(e.format)}`;
                      const badge = editionBadge(e);
                      return (
                        <tr key={e.id} className="border-t border-line">
                          <td aria-hidden />
                          <td className="py-2 pr-3 pl-[46px] whitespace-nowrap">
                            <Link
                              href={bookEditHref(work.id, e.id)}
                              className="font-semibold underline underline-offset-2 hover:decoration-2"
                            >
                              Edit edition<span className="sr-only">: {label}</span>
                            </Link>
                            {e.isDefault && work.editions.length > 1 && (
                              <span className="ml-2 text-xs text-ink-3">Default</span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{label}</td>
                          <td className="max-w-[180px] px-3 py-2">
                            <span className="block truncate">{e.publisher?.name ?? '—'}</span>
                            <span className="block truncate text-xs text-ink-3">
                              {e.supplier ? `Supplier: ${e.supplier.name}` : 'No supplier yet'}
                            </span>
                          </td>
                          <td className="px-3 py-2 tabular-nums">{e.isbn13 ?? '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatPKR(e.pricePaisa)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {e.salePricePaisa == null ? (
                              <>
                                <span aria-hidden>—</span>
                                <span className="sr-only">No sale</span>
                              </>
                            ) : (
                              formatPKR(e.salePricePaisa)
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <StockInput editionId={e.id} stockQty={e.stockQty} label={`${work.title}, ${label}`} />
                          </td>
                          <td className="py-2 pr-4 pl-3">
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          </>
        )}

        {shown && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <p className="text-sm text-ink-2" role="status">
              {shown}
              {query.q ? ` matching “${query.q}”` : ''}
            </p>
            {list.pageCount > 1 && (
              <nav aria-label="Pages" className="flex gap-2">
                {list.page > 1 ? (
                  <Link
                    href={booksHref({ ...query, page: list.page - 1 })}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Previous
                  </Link>
                ) : (
                  <span aria-hidden className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'opacity-50')}>
                    Previous
                  </span>
                )}
                {list.page < list.pageCount ? (
                  <Link
                    href={booksHref({ ...query, page: list.page + 1 })}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Next
                  </Link>
                ) : (
                  <span aria-hidden className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'opacity-50')}>
                    Next
                  </span>
                )}
              </nav>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
