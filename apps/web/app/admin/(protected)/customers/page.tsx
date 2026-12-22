import type { AdminCustomerList } from '@rp/shared/admin-customers';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CustomerPanel, CustomerSelection, CustomerTable } from '@/components/admin/customers/customer-list';
import { buttonVariants } from '@/components/ui/button';
import {
  customersApiPath,
  customersExportHref,
  customersHref,
  hasCustomerFilters,
  parseCustomersQuery,
} from '@/lib/admin-customers';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Customers' };

const FILTER = 'h-11 rounded-lg border border-input bg-surface px-2.5 text-base lg:h-[38px] lg:text-sm';
const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-PK')} ${n === 1 ? one : many}`;

/** Everyone who has ordered, by phone number (design: admin/customers.html): their orders, spend, refusals, account. */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = parseCustomersQuery(params);
  // The filter form sends its empty fields too (`?q=&city=…`): one clean address for the list instead.
  if (Object.values(params).some((v) => v === '')) redirect(customersHref(query));
  const list = await adminGet<AdminCustomerList>(customersApiPath(query));
  const { summary } = list;
  const first = (list.page - 1) * 50 + 1;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold text-balance">Customers</h1>
          <p className="text-sm text-ink-3">
            {count(summary.customers, 'customer', 'customers')} · {summary.withAccount.toLocaleString('en-PK')} with an
            account · {count(summary.refused, 'has', 'have')} refused a parcel
            {summary.prepayOnly > 0 && `, ${summary.prepayOnly.toLocaleString('en-PK')} must pay first`}. Each phone
            number that has ordered is one customer.
          </p>
        </div>
        <a href={customersExportHref(query)} download className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Export CSV<span className="sr-only"> of this list</span>
        </a>
      </div>

      <CustomerSelection items={list.items}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-label="Customers" className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface">
            <form
              method="get"
              action="/admin/customers"
              role="search"
              className="flex flex-wrap items-center gap-2 p-3"
            >
              <label htmlFor="q" className="sr-only">
                Search
              </label>
              <input
                id="q"
                name="q"
                type="search"
                defaultValue={query.q}
                placeholder="Name, phone or order no.…"
                spellCheck={false}
                maxLength={100}
                className={cn(FILTER, 'w-full max-w-[320px] min-w-[200px] flex-1')}
              />
              <label htmlFor="city" className="sr-only">
                City
              </label>
              <input
                id="city"
                name="city"
                defaultValue={query.city}
                placeholder="City"
                maxLength={60}
                className={cn(FILTER, 'w-32')}
              />
              <label htmlFor="account" className="sr-only">
                Account
              </label>
              <select id="account" name="account" defaultValue={query.account ?? ''} className={FILTER}>
                <option value="">All customers</option>
                <option value="yes">With an account</option>
                <option value="no">Guests only</option>
              </select>
              <label htmlFor="sort" className="sr-only">
                Order
              </label>
              <select id="sort" name="sort" defaultValue={query.sort} className={FILTER}>
                <option value="recent">Latest order first</option>
                <option value="orders">Most orders</option>
                <option value="spent">Most spent</option>
              </select>
              <label className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold lg:min-h-[38px]">
                <input
                  type="checkbox"
                  name="refused"
                  value="1"
                  defaultChecked={!!query.refused}
                  className="size-[18px] accent-ink"
                />
                Refused a parcel
              </label>
              <button
                type="submit"
                className="inline-flex h-11 items-center rounded-lg bg-ink px-3.5 text-sm font-bold text-surface hover:bg-ink-2 lg:h-[38px]"
              >
                Search
              </button>
              {(query.q || hasCustomerFilters(query)) && (
                <Link href={customersHref({ sort: query.sort })} className="px-2 text-sm font-semibold underline">
                  Clear
                </Link>
              )}
            </form>

            {list.items.length === 0 ? (
              <div className="flex flex-col items-start gap-3 border-t border-line p-5">
                <p className="font-semibold">
                  {list.total > 0
                    ? 'No customers on this page.'
                    : query.q
                      ? `No customers match “${query.q}”.`
                      : hasCustomerFilters(query)
                        ? 'No customers match these filters.'
                        : 'No customers yet. Everyone who places an order appears here.'}
                </p>
                {list.total > 0 && (
                  <Link
                    href={customersHref({ ...query, page: 1 })}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Go to the first page
                  </Link>
                )}
              </div>
            ) : (
              <CustomerTable items={list.items} />
            )}

            {list.total > 0 && (
              <nav
                aria-label="Pages"
                className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3"
              >
                <span className="text-sm text-ink-3">
                  {list.items.length > 0
                    ? `Showing ${first}–${first + list.items.length - 1} of ${list.total}`
                    : count(list.total, 'customer', 'customers')}
                </span>
                {list.pageCount > 1 && (
                  <span className="flex gap-2">
                    {list.page > 1 && (
                      <Link
                        href={customersHref({ ...query, page: list.page - 1 })}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        Previous
                      </Link>
                    )}
                    {list.page < list.pageCount && (
                      <Link
                        href={customersHref({ ...query, page: list.page + 1 })}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        Next
                      </Link>
                    )}
                  </span>
                )}
              </nav>
            )}
          </section>
          {list.items.length > 0 && <CustomerPanel />}
        </div>
      </CustomerSelection>
    </div>
  );
}
