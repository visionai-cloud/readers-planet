import { formatPKR } from '@rp/shared';
import { orderLabel } from '@rp/shared/checkout';
import type { AdminDashboard } from '@rp/shared/admin-orders';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { StaffBookRequest } from '@/components/admin/content/request-row';
import { OrderStatusLabel } from '@/components/admin/orders/order-status';
import { bookEditHref } from '@/lib/admin-books';
import { adminGet, currentStaff, getWaitingCounts } from '@/lib/admin-session';
import { optional } from '@/lib/api';
import { cn } from '@/lib/utils';

const HOUR = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Karachi' });
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const count = new Intl.NumberFormat('en');

const greeting = () => {
  const h = Number(HOUR.format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/**
 * The admin's home (design: design/admin/index.html): what is waiting, how today is going, the last two weeks' orders,
 * books running low, the newest orders and book requests.
 */
export default async function AdminHome() {
  const [{ staff }, counts, data, requests] = await Promise.all([
    currentStaff(),
    optional(getWaitingCounts(), 'what is waiting'),
    optional(adminGet<AdminDashboard>('v1/admin/dashboard'), 'the dashboard'),
    optional(
      adminGet<{ items: StaffBookRequest[]; counts: { NEW: number } }>('v1/admin/book-requests?status=NEW'),
      'book requests',
    ),
  ]);
  const firstName = staff?.name.split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[28px] font-bold">
          {greeting()}, {firstName}
        </h1>
        <p className="text-sm text-ink-3">Here is what needs doing today.</p>
      </div>

      {counts && (
        <ul aria-label="Waiting for you" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Task
            href="/admin/orders"
            title={`${count.format(counts.toConfirm)} ${counts.toConfirm === 1 ? 'order' : 'orders'} to confirm by phone`}
            note="Cash on delivery: call or WhatsApp before packing."
            action="Start calling"
            urgent={counts.toConfirm > 0}
          />
          <Task
            href="/admin/orders?view=to-verify"
            title={`${count.format(counts.toVerify)} bank transfer ${counts.toVerify === 1 ? 'receipt' : 'receipts'} to check`}
            note={`${count.format(counts.awaitingPayment)} more waiting for the customer to pay.`}
            action="Check payments"
            urgent={counts.toVerify > 0}
          />
          <Task
            href="/admin/orders?view=to-ship"
            title={`${count.format(counts.toShip)} ${counts.toShip === 1 ? 'order' : 'orders'} to ship`}
            note={`${count.format(counts.shipped)} with the courier now.`}
            action="Book couriers"
            urgent={counts.toShip > 0}
          />
          {requests && (
            <Task
              href="/admin/requests"
              title={`${count.format(requests.counts.NEW)} new book ${requests.counts.NEW === 1 ? 'request' : 'requests'}`}
              note="Find the book, then reply with a price and a date."
              action="Reply"
              urgent={requests.counts.NEW > 0}
            />
          )}
          {data && (
            <Task
              href="/admin/books"
              title={`${count.format(data.lowStock.length)}${data.lowStock.length === 6 ? '+' : ''} ${data.lowStock.length === 1 ? 'book' : 'books'} low on stock`}
              note="Stocked editions with 3 copies or fewer."
              action="Reorder"
              urgent={data.lowStock.length > 0}
            />
          )}
        </ul>
      )}

      {data && (
        <>
          <ul aria-label="Figures" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Figure label="Orders today" value={count.format(data.today.orders)} />
            <Figure
              label="Ordered today"
              value={formatPKR(data.today.salesPaisa)}
              note="Before confirmation and payment"
            />
            <Figure
              label="Average order"
              value={data.averageOrderPaisa == null ? '—' : formatPKR(data.averageOrderPaisa)}
              note="Last 30 days"
            />
            <Figure
              label="Returned to origin"
              value={data.returnedPercent == null ? '—' : `${data.returnedPercent}%`}
              note="Of orders sent, last 30 days"
              warn={(data.returnedPercent ?? 0) >= 10}
            />
            <Figure
              label="COD confirmed"
              value={data.codConfirmedPercent == null ? '—' : `${data.codConfirmedPercent}%`}
              note="Of COD orders decided, last 30 days"
            />
            <Figure label="Print jobs printing" value={count.format(data.printing)} />
            <Figure
              label="Waiting for stock"
              value={count.format(data.awaitingStock)}
              note="Orders with a book to order in"
              warn={data.awaitingStock > 0}
            />
            <Figure label="New customers" value={count.format(data.newCustomers)} note="Accounts opened today" />
          </ul>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Card title="Orders, last 14 days" end={<Legend />}>
                <Chart daily={data.daily} />
              </Card>
              <Card
                title="Latest orders"
                end={
                  <Link href="/admin/orders?view=all" className={SMALL_BUTTON}>
                    All orders
                  </Link>
                }
              >
                {data.latest.length === 0 ? (
                  <p className="px-[18px] py-4 text-sm text-ink-3">No orders yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                      <thead>
                        <tr className="text-left text-xs font-bold text-ink-2">
                          <th scope="col" className="px-[18px] py-2.5">
                            Order
                          </th>
                          <th scope="col" className="px-3 py-2.5">
                            Customer
                          </th>
                          <th scope="col" className="px-3 py-2.5">
                            City
                          </th>
                          <th scope="col" className="px-3 py-2.5">
                            Payment
                          </th>
                          <th scope="col" className="px-3 py-2.5 text-right">
                            Total
                          </th>
                          <th scope="col" className="px-[18px] py-2.5">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.latest.map((o) => (
                          <tr key={o.id} className="border-t border-line">
                            <td className="px-[18px] py-2.5">
                              <Link href={`/admin/orders/${o.id}`} className="font-bold underline underline-offset-2">
                                <span translate="no">{orderLabel(o.number)}</span>
                              </Link>
                            </td>
                            <td className="px-3 py-2.5">{o.customerName}</td>
                            <td className="px-3 py-2.5">{o.city}</td>
                            <td className="px-3 py-2.5">{o.paymentMethod === 'COD' ? 'COD' : 'Bank transfer'}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{formatPKR(o.totalPaisa)}</td>
                            <td className="px-[18px] py-2.5">
                              <OrderStatusLabel order={o} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <Card
                title="Low stock"
                end={
                  <Link href="/admin/books" className={SMALL_BUTTON}>
                    Catalog
                  </Link>
                }
              >
                {data.lowStock.length === 0 ? (
                  <p className="px-[18px] py-4 text-sm text-ink-3">Every stocked book has more than 3 copies.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs font-bold text-ink-2">
                        <th scope="col" className="px-[18px] py-2">
                          Book
                        </th>
                        <th scope="col" className="px-2 py-2 text-right">
                          Left
                        </th>
                        <th scope="col" className="px-[18px] py-2 text-right">
                          Sold 7d
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.lowStock.map((e) => (
                        <tr key={e.editionId} className="border-t border-line">
                          <td className="px-[18px] py-2.5">
                            <Link href={bookEditHref(e.workId)} className="font-bold hover:underline">
                              {e.title}
                            </Link>
                            <span className="block text-xs text-ink-3">{e.label}</span>
                          </td>
                          <td
                            className={cn(
                              'px-2 py-2.5 text-right font-bold tabular-nums',
                              e.stockQty <= 1 && 'text-bad',
                            )}
                          >
                            {e.stockQty}
                          </td>
                          <td className="px-[18px] py-2.5 text-right tabular-nums">{e.sold7}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>

              {requests && (
                <Card
                  title="Book requests"
                  end={
                    requests.counts.NEW > 0 && (
                      <span className="inline-flex h-6 items-center rounded-md bg-marigold-soft px-2 text-xs font-bold text-marigold-ink">
                        {requests.counts.NEW} new
                      </span>
                    )
                  }
                >
                  {requests.items.length === 0 ? (
                    <p className="px-[18px] py-4 text-sm text-ink-3">No new requests.</p>
                  ) : (
                    <ul>
                      {requests.items.slice(0, 4).map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-3 border-t border-line px-[18px] py-2.5 first:border-t-0"
                        >
                          <span className="min-w-0 text-sm">
                            <strong>{r.title}</strong>
                            {r.author && <span className="text-ink-3">, {r.author}</span>}
                          </span>
                          <Link href="/admin/requests" className={SMALL_BUTTON}>
                            Reply<span className="sr-only">: {r.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const SMALL_BUTTON =
  'inline-flex h-9 shrink-0 items-center rounded-lg border border-line-strong bg-surface px-3 text-[13px] font-bold hover:border-ink';

function Task({
  href,
  title,
  note,
  action,
  urgent,
}: {
  href: string;
  title: string;
  note: string;
  action: string;
  urgent: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex h-full items-start justify-between gap-3 rounded-xl border border-line bg-surface px-[18px] py-3.5 hover:border-ink"
      >
        <span className="flex flex-col gap-0.5">
          <span className="font-bold">{title}</span>
          <span className="text-[13px] text-ink-3">{note}</span>
        </span>
        <span
          className={cn(
            'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-bold',
            urgent ? 'bg-marigold-soft text-marigold-ink' : 'bg-soft text-ink-2',
          )}
        >
          <span aria-hidden className={cn('size-1.5 rounded-full', urgent ? 'bg-warn' : 'bg-faint')} />
          {urgent ? action : 'Clear'}
        </span>
      </Link>
    </li>
  );
}

function Figure({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <li
      className={cn(
        'flex flex-col gap-0.5 rounded-xl border border-line bg-surface px-[18px] py-3.5',
        warn && 'border-[#f0d49a] bg-[#fffbf0]',
      )}
    >
      <span className="text-[13px] font-semibold text-ink-3">{label}</span>
      <span className="text-[26px] font-extrabold tabular-nums">{value}</span>
      {note && <span className="text-xs text-ink-3">{note}</span>}
    </li>
  );
}

function Card({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-[18px] py-3.5">
        <h2 className="font-sans text-base font-bold">{title}</h2>
        {end}
      </div>
      {children}
    </section>
  );
}

function Legend() {
  return (
    <span className="flex items-center gap-3 text-xs text-ink-2">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-sm bg-ink" />
        Cash on delivery
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2.5 rounded-sm bg-marigold" />
        Bank transfer
      </span>
    </span>
  );
}

/** Stacked bars, one a day (CSS only: no chart library in the admin's bundle). The table under it says the same. */
function Chart({ daily }: { daily: AdminDashboard['daily'] }) {
  const max = Math.max(1, ...daily.map((d) => d.cod + d.online));
  return (
    <figure className="px-[18px] pt-4 pb-3">
      <div aria-hidden className="flex h-40 items-end gap-1.5 border-b border-line">
        {daily.map((d) => (
          <div key={d.date} className="flex h-full flex-1 flex-col justify-end">
            <div className="bg-marigold" style={{ height: `${(d.online / max) * 100}%` }} />
            <div className="bg-ink" style={{ height: `${(d.cod / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div aria-hidden className="flex gap-1.5 pt-1.5 text-[11px] text-ink-3">
        {daily.map((d, i) => (
          <span key={d.date} className="flex-1 text-center">
            {i % 2 === 0 ? DAY.format(new Date(d.date)) : ''}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Orders each day</caption>
          <thead>
            <tr>
              <th>Day</th>
              <th>Cash on delivery</th>
              <th>Bank transfer</th>
            </tr>
          </thead>
          <tbody>
            {daily.map((d) => (
              <tr key={d.date}>
                <td>{DAY.format(new Date(d.date))}</td>
                <td>{d.cod}</td>
                <td>{d.online}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
