import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import type { AdminOrderList, OrderView } from '@rp/shared/admin-orders';
import { orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import Link from 'next/link';
import { OrderStatusLabel } from '@/components/admin/orders/order-status';
import { inputClass } from '@/components/forms/fields';
import { buttonVariants } from '@/components/ui/button';
import { ordersApiPath, ordersHref, orderTime, parseOrdersQuery } from '@/lib/admin-orders';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Orders' };

const TABS: { view: OrderView; label: string; count?: keyof AdminOrderList['counts'] }[] = [
  { view: 'to-confirm', label: 'To confirm', count: 'toConfirm' },
  { view: 'to-verify', label: 'To verify', count: 'toVerify' },
  { view: 'awaiting-payment', label: 'Awaiting payment', count: 'awaitingPayment' },
  { view: 'to-ship', label: 'To ship', count: 'toShip' },
  { view: 'shipped', label: 'Shipped', count: 'shipped' },
  { view: 'all', label: 'All orders' },
];

const EMPTY: Record<OrderView, string> = {
  'to-confirm': 'No orders waiting to be confirmed.',
  'to-verify': 'No bank transfer receipts waiting to be checked.',
  'awaiting-payment': 'No bank transfer orders waiting for their payment.',
  'to-ship': 'No confirmed orders waiting to ship.',
  shipped: 'No orders with the courier.',
  all: 'No orders yet.',
};

/** The orders staff work from: to confirm (oldest first: call these), to ship, with the courier, and all of them. */
export default async function OrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseOrdersQuery(await searchParams);
  const list = await adminGet<AdminOrderList>(ordersApiPath(query));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-serif text-3xl font-bold text-balance">Orders</h1>

      <nav aria-label="Order lists" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-1 border-b border-line">
          {TABS.map((t) => {
            const current = t.view === query.view;
            return (
              <li key={t.view}>
                <Link
                  href={ordersHref({ view: t.view, q: query.q })}
                  aria-current={current ? 'page' : undefined}
                  className="flex min-h-11 items-center gap-2 border-b-[3px] border-transparent px-3 text-sm font-semibold whitespace-nowrap text-ink-2 hover:text-ink aria-[current=page]:border-marigold aria-[current=page]:text-ink"
                >
                  {t.label}
                  {t.count && (
                    <span className="rounded-full bg-soft px-2 text-xs leading-5 tabular-nums">
                      {list.counts[t.count]}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <form method="get" action="/admin/orders" role="search" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value={query.view} />
        <div className="flex min-w-[min(100%,320px)] flex-1 flex-col gap-1.5">
          <label htmlFor="q" className="text-sm font-bold">
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Order number, phone or name…"
            maxLength={100}
            className={inputClass}
          />
        </div>
        <button type="submit" className={buttonVariants({ variant: 'dark' })}>
          Search
        </button>
        {query.q && (
          <Link href={ordersHref({ view: query.view })} className={buttonVariants({ variant: 'link' })}>
            Clear
          </Link>
        )}
      </form>

      {list.items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-6">
          <p className="font-semibold">
            {list.total > 0
              ? 'No orders on this page.'
              : query.q
                ? `No orders match “${query.q}” here.`
                : EMPTY[query.view]}
          </p>
          {list.total > 0 && (
            <Link
              href={ordersHref({ ...query, page: 1 })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Go to the first page
            </Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-ink-3">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Order</th>
                <th className="px-3 py-2.5 font-semibold">Customer</th>
                <th className="hidden px-3 py-2.5 font-semibold md:table-cell">City</th>
                <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                <th className="px-4 py-2.5 font-semibold">State</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((o) => (
                <tr key={o.id} className="border-b border-line align-top last:border-b-0">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-bold whitespace-nowrap tabular-nums underline-offset-4 hover:underline"
                      translate="no"
                    >
                      {orderLabel(o.number)}
                    </Link>
                    <span className="block text-ink-3">{orderTime(o.placedAt)}</span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="font-semibold break-words">{o.customerName}</span>
                    <span className="block text-ink-3 tabular-nums">{formatPakistaniMobile(o.phone)}</span>
                  </td>
                  <td className="hidden px-3 py-3 md:table-cell">{o.city}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                    {formatPKR(o.totalPaisa)}
                    <span className="block text-ink-3">{o.itemCount === 1 ? '1 book' : `${o.itemCount} books`}</span>
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusLabel order={o} />
                  </td>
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
              href={ordersHref({ ...query, page: list.page - 1 })}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
            >
              Previous
            </Link>
          )}
          <span className="text-sm text-ink-2">
            Page {list.page} of {list.pageCount}
          </span>
          {list.page < list.pageCount && (
            <Link
              href={ordersHref({ ...query, page: list.page + 1 })}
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
