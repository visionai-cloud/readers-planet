import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import type { AdminOrder } from '@rp/shared/admin-orders';
import { orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PrintButton } from '@/components/admin/orders/print-button';
import { orderTime } from '@/lib/admin-orders';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Packing slips' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Packing slips for the orders ticked in a list (design: orders.html's Print invoices): one a page, with the address,
 * the books and what the rider collects. Opened from the list's bulk bar (`?ids=…`).
 */
export default async function SlipsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = (await searchParams).ids;
  const ids = [...new Set([raw ?? []].flat().flatMap((v) => v.split(',')))].filter((v) => UUID.test(v)).slice(0, 100);
  const orders =
    ids.length === 0
      ? []
      : (
          await adminGet<{ orders: AdminOrder[] }>(
            `v1/admin/orders/many?${new URLSearchParams({ ids: ids.join(',') })}`,
          )
        ).orders;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold">Packing slips</h1>
          <p className="text-sm text-ink-3">
            {orders.length === 1 ? '1 order' : `${orders.length} orders`}, one to a printed page.
          </p>
        </div>
        {orders.length > 0 && <PrintButton />}
      </div>
      {orders.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-5">
          No orders chosen. Tick them in a{' '}
          <Link href="/admin/orders" className="font-semibold underline">
            list of orders
          </Link>
          , then Print packing slips.
        </p>
      ) : (
        orders.map((o) => <Slip key={o.id} order={o} />)
      )}
    </div>
  );
}

function Slip({ order: o }: { order: AdminOrder }) {
  const collect = o.paymentMethod === 'COD' && o.paymentStatus !== 'PAID';
  return (
    <article
      aria-label={`Packing slip ${orderLabel(o.number)}`}
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 break-after-page print:rounded-none print:border-0 print:p-0"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <span className="font-serif text-xl font-bold">Readers Planet</span>
        <span className="text-right">
          <span className="block text-lg font-bold" translate="no">
            {orderLabel(o.number)}
          </span>
          <span className="text-sm text-ink-3">Placed {orderTime(o.placedAt)}</span>
        </span>
      </header>
      <section aria-label="Deliver to" className="flex flex-col gap-0.5">
        <span className="text-xs font-bold text-ink-3">Deliver to</span>
        <span className="text-lg font-semibold">{o.customerName}</span>
        <span className="tabular-nums">{formatPakistaniMobile(o.phone)}</span>
        <span>{[o.address.line1, o.address.area, o.address.city].join(', ')}</span>
        {o.address.landmark && <span>Near {o.address.landmark}</span>}
      </section>
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs text-ink-3">
          <tr>
            <th scope="col" className="py-1.5 font-bold">
              Book
            </th>
            <th scope="col" className="py-1.5 font-bold">
              Edition
            </th>
            <th scope="col" className="py-1.5 text-right font-bold">
              Copies
            </th>
          </tr>
        </thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.id} className="border-b border-line last:border-b-0">
              <td className="py-1.5">{i.title}</td>
              <td className="py-1.5 text-ink-2">{i.formatLabel}</td>
              <td className="py-1.5 text-right tabular-nums">{i.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-lg font-bold">
        {collect
          ? `Collect ${formatPKR(o.totalPaisa)} cash on delivery`
          : o.paymentStatus === 'PAID'
            ? `Paid · ${formatPKR(o.totalPaisa)}`
            : `Not paid yet · ${formatPKR(o.totalPaisa)}`}
      </p>
      {o.customerNote && <p className="text-sm">Customer’s note: {o.customerNote}</p>}
    </article>
  );
}
