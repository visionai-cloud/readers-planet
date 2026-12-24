import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import type { AdminOrderList, OrderView } from '@rp/shared/admin-orders';
import { orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/admin/badge';
import { BULK_FORM, BulkBar, SelectAll } from '@/components/admin/orders/bulk-bar';
import { OrderStatusLabel } from '@/components/admin/orders/order-status';
import { buttonVariants } from '@/components/ui/button';
import {
  deliveryBadge,
  ordersApiPath,
  ordersHref,
  orderTime,
  hasOrderFilters,
  ordersExportHref,
  parseOrdersQuery,
  paymentBadge,
  queueCells,
} from '@/lib/admin-orders';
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

const FILTER = 'h-11 rounded-lg border border-input bg-surface px-2.5 text-base lg:h-[38px] lg:text-sm';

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
  const params = await searchParams;
  const query = parseOrdersQuery(params);
  // The filter form sends its empty fields too (`?q=&payment=…`): one clean address for the list instead.
  if (Object.values(params).some((v) => v === '')) redirect(ordersHref(query));
  const list = await adminGet<AdminOrderList>(ordersApiPath(query));

  const first = (list.page - 1) * 50 + 1;
  // The rows on screen: the bulk bar recounts its ticks when they change.
  const rows = list.items.map((o) => o.id).join(',');
  // COD confirmation (design: cod-queue.html): the calls made and who the customer is, in place of the states.
  const calling = query.view === 'to-confirm';
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold text-balance">Orders</h1>
          <p className="text-sm text-ink-3">
            Each list below is a work queue. Payment and delivery are tracked separately.
          </p>
        </div>
        {/* A plain link: the browser downloads the file the API sends (design: orders.html). */}
        <a href={ordersExportHref(query)} download className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Export CSV<span className="sr-only"> of this list</span>
        </a>
      </div>

      <section aria-label="Orders" className="overflow-hidden rounded-xl border border-line bg-surface">
        <nav aria-label="Order lists" className="overflow-x-auto px-3">
          <ul className="flex gap-1 border-b border-line">
            {TABS.map((t) => {
              const current = t.view === query.view;
              return (
                <li key={t.view}>
                  <Link
                    href={ordersHref({ view: t.view, q: query.q })}
                    aria-current={current ? 'page' : undefined}
                    className="-mb-px flex min-h-11 items-center gap-2 border-b-[3px] border-transparent px-3 text-sm font-semibold whitespace-nowrap text-ink-3 hover:text-ink aria-[current=page]:border-marigold aria-[current=page]:text-ink"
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

        <form method="get" action="/admin/orders" role="search" className="flex flex-wrap items-center gap-2 p-3">
          <input type="hidden" name="view" value={query.view} />
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Order no., name or phone…"
            spellCheck={false}
            maxLength={100}
            className="h-11 w-full max-w-[320px] min-w-0 flex-1 rounded-lg border border-input bg-surface px-2.5 text-base lg:h-[38px] lg:text-sm"
          />
          <label htmlFor="payment" className="sr-only">
            Payment
          </label>
          <select id="payment" name="payment" defaultValue={query.payment ?? ''} className={FILTER}>
            <option value="">Any payment</option>
            <option value="COD">Cash on delivery</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
          </select>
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
          <label htmlFor="from" className="text-xs font-semibold text-ink-3">
            From
          </label>
          <input id="from" name="from" type="date" defaultValue={query.from} className={FILTER} />
          <label htmlFor="to" className="text-xs font-semibold text-ink-3">
            to
          </label>
          <input id="to" name="to" type="date" defaultValue={query.to} className={FILTER} />
          <label htmlFor="sort" className="sr-only">
            Order
          </label>
          <select id="sort" name="sort" defaultValue={query.sort ?? ''} className={FILTER}>
            <option value="">{query.view === 'all' ? 'Newest first' : 'Oldest first'}</option>
            <option value={query.view === 'all' ? 'oldest' : 'newest'}>
              {query.view === 'all' ? 'Oldest first' : 'Newest first'}
            </option>
          </select>
          <button
            type="submit"
            className="inline-flex h-11 items-center rounded-lg bg-ink px-3.5 text-sm font-bold text-surface hover:bg-ink-2 lg:h-[38px]"
          >
            Search
          </button>
          {(query.q || hasOrderFilters(query)) && (
            <Link href={ordersHref({ view: query.view })} className="px-2 text-sm font-semibold underline">
              Clear
            </Link>
          )}
        </form>

        {list.items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 border-t border-line p-5">
            <p className="font-semibold">
              {list.total > 0
                ? 'No orders on this page.'
                : query.q
                  ? `No orders match “${query.q}” here.`
                  : hasOrderFilters(query)
                    ? 'No orders match these filters here.'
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
          <>
            <div className="flex flex-col gap-2 px-3 pb-3">
              {/* The ticked rows' boxes (form=) open their packing slips; the bar's courier hand-over posts them. */}
              <form id={BULK_FORM} method="get" action="/admin/orders/slips" target="_blank" />
              <BulkBar handOver={query.view === 'to-ship'} rows={rows} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-y border-line bg-[#f7f8fa] text-xs text-ink-2">
                  <tr>
                    <th scope="col" className="w-10 py-2.5 pr-0 pl-4">
                      <SelectAll rows={rows} />
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-bold">
                      Order
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Customer
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      City
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Items
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Total
                    </th>
                    {calling ? (
                      <>
                        <th scope="col" className="px-3 py-2.5 font-bold">
                          Calls
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-bold">
                          Last call
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-bold">
                          Flags
                        </th>
                      </>
                    ) : (
                      <>
                        <th scope="col" className="px-3 py-2.5 font-bold">
                          Payment
                        </th>
                        <th scope="col" className="px-3 py-2.5 font-bold">
                          Delivery
                        </th>
                        <th scope="col" className="px-4 py-2.5 font-bold">
                          State
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((o) => {
                    const pay = paymentBadge(o);
                    const ship = deliveryBadge(o);
                    const cells = o.queue && queueCells(o.queue);
                    return (
                      <tr key={o.id} className="border-b border-line align-top last:border-b-0">
                        <td className="py-3 pr-0 pl-4">
                          <input
                            type="checkbox"
                            name="ids"
                            value={o.id}
                            form={BULK_FORM}
                            aria-label={`Select ${orderLabel(o.number)}`}
                            className="size-[18px] accent-ink"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/admin/orders/${o.id}`}
                            className="font-bold whitespace-nowrap tabular-nums underline underline-offset-2"
                            translate="no"
                          >
                            {orderLabel(o.number)}
                          </Link>
                          <span className="block text-xs text-ink-3">{orderTime(o.placedAt)}</span>
                          {o.giftWrap && (
                            <span className="mt-1 block">
                              <Badge tone="warn">Gift wrap</Badge>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-semibold break-words">{o.customerName}</span>
                          <span className="block text-xs text-ink-3 tabular-nums">
                            {formatPakistaniMobile(o.phone)}
                          </span>
                        </td>
                        <td className="px-3 py-3">{o.city}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{o.itemCount}</td>
                        <td className="px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums">
                          {formatPKR(o.totalPaisa)}
                        </td>
                        {calling && cells ? (
                          <>
                            <td className="px-3 py-3">
                              <Badge tone={cells.attempt.tone}>{cells.attempt.label}</Badge>
                            </td>
                            <td className="px-3 py-3">{cells.lastCall}</td>
                            <td className="px-4 py-3">
                              <span className="flex flex-wrap gap-1">
                                {cells.flags.map((f) => (
                                  <Badge key={f.label} tone={f.tone}>
                                    {f.label}
                                  </Badge>
                                ))}
                              </span>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-3">
                              <span className="block">{pay.method}</span>
                              <Badge tone={pay.tone}>{pay.label}</Badge>
                            </td>
                            <td className="px-3 py-3">
                              <Badge tone={ship.tone}>{ship.label}</Badge>
                            </td>
                            <td className="px-4 py-3">
                              <OrderStatusLabel order={o} />
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {list.total > 0 && (
          <nav
            aria-label="Pages"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3"
          >
            <span className="text-sm text-ink-3">
              Showing {first}–{first + list.items.length - 1} of {list.total}
            </span>
            {list.pageCount > 1 && (
              <span className="flex gap-2">
                {list.page > 1 && (
                  <Link
                    href={ordersHref({ ...query, page: list.page - 1 })}
                    className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                  >
                    Previous
                  </Link>
                )}
                {list.page < list.pageCount && (
                  <Link
                    href={ordersHref({ ...query, page: list.page + 1 })}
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
    </div>
  );
}
