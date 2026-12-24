import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import { whatsappConfirmHref, type AdminOrder } from '@rp/shared/admin-orders';
import { orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { Badge } from '@/components/admin/badge';
import { NoteForm, OrderActions } from '@/components/admin/orders/order-actions';
import { OrderStatusLabel } from '@/components/admin/orders/order-status';
import { FormSection } from '@/components/forms/fields';
import { buttonVariants } from '@/components/ui/button';
import { customersHref, noteChanged } from '@/lib/admin-customers';
import { eventLabel, historyBadges, orderTime, shelfLabel } from '@/lib/admin-orders';
import { adminGetById } from '@/lib/admin-session';

type Props = { params: Promise<{ id: string }> };

const PAYMENT: Record<AdminOrder['paymentMethod'], string> = {
  COD: 'Cash on delivery',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa',
  BANK_TRANSFER: 'Bank transfer',
};

const RECEIPT_STATUS: Record<AdminOrder['payments'][number]['status'], string> = {
  PENDING: 'Waiting to be checked',
  SUCCEEDED: 'Received',
  FAILED: 'Not accepted (rejected, or a newer one sent)',
  REFUNDED: 'Refunded',
};

/** What the total line says: paid, to collect, to be paid, or nothing owed (cancelled, or the parcel came back). */
function totalLabel(order: AdminOrder) {
  // A parcel that came back: whether a paid one is refunded is the shop's call, so it isn't said to be owed.
  if (order.fulfilmentStatus === 'RETURNED_TO_ORIGIN') {
    if (order.paymentStatus === 'PAID') return 'Total paid (the parcel came back)';
    if (order.paymentStatus === 'REFUNDED') return 'Total, refunded';
    return 'Total (the parcel came back: nothing collected)';
  }
  if (order.status === 'CANCELLED') {
    if (order.paymentStatus === 'PAID') return 'Total paid: refund owed';
    if (order.paymentStatus === 'REFUNDED') return 'Total, refunded';
    return 'Total (cancelled: nothing to collect)';
  }
  if (order.paymentStatus === 'PAID') return 'Total, paid';
  return order.paymentMethod === 'COD' ? 'Total, to collect on delivery' : 'Total, not paid yet';
}
/** The order, once per request (metadata and page share it); the admin's 404 for an unknown id. */
const load = cache((id: string) => adminGetById<AdminOrder>((id) => `v1/admin/orders/${id}`, id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: orderLabel((await load((await params).id)).number) };
}

/** One order: who and where, the books, what to do next, and everything that has happened to it. */
export default async function OrderPage({ params }: Props) {
  const order = await load((await params).id);
  const phone = formatPakistaniMobile(order.phone);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-2">
        <Link href="/admin/orders" className="underline-offset-4 hover:underline">
          Orders
        </Link>
        <span aria-hidden> / </span>
        <span aria-current="page" translate="no">
          {orderLabel(order.number)}
        </span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-3xl font-bold" translate="no">
            {orderLabel(order.number)}
          </h1>
          <p className="text-ink-2">
            Placed {orderTime(order.placedAt)} · {PAYMENT[order.paymentMethod]} · {formatPKR(order.totalPaisa)}
          </p>
        </div>
        <OrderStatusLabel order={order} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
        {/* min-w-0: the books table scrolls inside its card instead of widening the page on phones. */}
        <div className="flex min-w-0 flex-col gap-6">
          <FormSection title="Customer">
            <div className="flex flex-col gap-1">
              <p className="text-lg font-semibold break-words">{order.customerName}</p>
              <p className="tabular-nums">{phone}</p>
              {order.email && <p className="text-ink-2 break-all">{order.email}</p>}
              <ul aria-label="Other orders from this number" className="flex flex-wrap gap-1.5 pt-1">
                {historyBadges(order.history).map((b) => (
                  <li key={b.label}>
                    <Badge tone={b.tone}>{b.label}</Badge>
                  </li>
                ))}
              </ul>
            </div>
            {/* Before the call buttons: whoever calls reads them first. */}
            {order.staffNote && (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-bold">Staff notes on this customer</h3>
                <p className="rounded-lg bg-soft px-3 py-2 break-words whitespace-pre-line">{order.staffNote.text}</p>
                <p className="text-[13px] text-ink-3">
                  {noteChanged(order.staffNote)}{' '}
                  <Link href={customersHref({ q: phone })} className="font-semibold text-ink-2 underline">
                    Change them on Customers
                  </Link>
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <a href={`tel:${order.phone}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Call {phone}
              </a>
              <a
                href={whatsappConfirmHref(order)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                WhatsApp<span className="sr-only"> {order.customerName} (opens WhatsApp)</span>
              </a>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold">Deliver to</h3>
              <p className="break-words">
                {order.address.line1}, {order.address.area}, {order.address.city}
              </p>
              {order.address.landmark && <p className="text-ink-2">Near {order.address.landmark}</p>}
            </div>
            {order.customerNote && (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-bold">Customer’s note</h3>
                <p className="break-words whitespace-pre-line">{order.customerNote}</p>
              </div>
            )}
          </FormSection>

          <FormSection title="Books">
            {order.giftWrap && (
              <p className="rounded-[10px] bg-marigold-soft px-3.5 py-2.5 text-sm font-semibold">
                Gift wrap this order: the customer asked for it
                {order.giftWrapPaisa ? ` (${formatPKR(order.giftWrapPaisa)})` : ' (free)'}.
              </p>
            )}
            <div className="-mx-5 overflow-x-auto sm:-mx-6">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="border-b border-line text-ink-3">
                  <tr>
                    <th className="py-2 pr-3 pl-5 font-semibold sm:pl-6">Book</th>
                    <th className="px-3 py-2 text-right font-semibold">Qty</th>
                    <th className="py-2 pr-5 pl-3 text-right font-semibold sm:pr-6">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id} className="border-b border-line align-top last:border-b-0">
                      <td className="py-3 pr-3 pl-5 sm:pl-6">
                        <span className="font-semibold break-words">{i.title}</span>
                        <span className="block text-ink-3">
                          {[i.formatLabel, i.isbn13].filter(Boolean).join(' · ')}
                        </span>
                        <span className="block text-ink-2">{shelfLabel(i)}</span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {i.quantity} × {formatPKR(i.unitPricePaisa)}
                      </td>
                      <td className="py-3 pr-5 pl-3 text-right tabular-nums sm:pr-6">{formatPKR(i.lineTotalPaisa)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="flex flex-col gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatPKR(order.subtotalPaisa)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Delivery</dt>
                <dd className="tabular-nums">{order.shippingPaisa ? formatPKR(order.shippingPaisa) : 'Free'}</dd>
              </div>
              {order.giftWrap && (
                <div className="flex justify-between gap-4">
                  <dt>Gift wrap</dt>
                  <dd className="tabular-nums">{order.giftWrapPaisa ? formatPKR(order.giftWrapPaisa) : 'Free'}</dd>
                </div>
              )}
              {order.discountPaisa > 0 && (
                <div className="flex justify-between gap-4">
                  <dt>Discount{order.discountCode && ` (${order.discountCode})`}</dt>
                  <dd className="tabular-nums text-ok">−{formatPKR(order.discountPaisa)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-line pt-2 text-base font-extrabold">
                <dt>{totalLabel(order)}</dt>
                <dd className="tabular-nums">{formatPKR(order.totalPaisa)}</dd>
              </div>
            </dl>
          </FormSection>

          {order.paymentMethod !== 'COD' && (
            <FormSection title="Payment">
              <p>
                {PAYMENT[order.paymentMethod]} · <span className="tabular-nums">{formatPKR(order.totalPaisa)}</span> ·
                reference <span translate="no">{orderLabel(order.number)}</span>
              </p>
              {order.status === 'PENDING_CONFIRMATION' && order.paymentStatus === 'UNPAID' && order.payBy && (
                <p className="text-ink-2">
                  Cancelled automatically, and its stock put back, if not paid by{' '}
                  <span className="font-semibold text-ink">{orderTime(order.payBy)}</span>.
                </p>
              )}
              {order.payments.length === 0 ? (
                <p className="text-ink-2">No receipt yet: the customer sends it from their order page.</p>
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Receipts">
                  {order.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold">{RECEIPT_STATUS[p.status]}</span>
                      <span className="text-sm text-ink-3">{orderTime(p.createdAt)}</span>
                      {p.hasReceipt && (
                        <a
                          href={`/api/v1/admin/payments/${p.id}/receipt`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-semibold underline underline-offset-4"
                        >
                          View receipt<span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </FormSection>
          )}

          {order.shipments.length > 0 && (
            <FormSection title="Shipment">
              <ul className="flex flex-col gap-1">
                {order.shipments.map((s) => (
                  <li key={s.id}>
                    <span className="font-semibold">{s.courier}</span>
                    {s.trackingNo && <span className="tabular-nums"> · {s.trackingNo}</span>}
                    <span className="block text-sm text-ink-3">Booked {orderTime(s.bookedAt)}</span>
                  </li>
                ))}
              </ul>
            </FormSection>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <OrderActions order={order} />
          <FormSection title="Timeline">
            <ol className="flex flex-col gap-4" aria-label="What has happened to this order">
              {order.events.map((e) => (
                <li key={e.id} className="flex flex-col gap-0.5">
                  <span className="font-semibold">{eventLabel(e.type)}</span>
                  {e.message && <span className="break-words whitespace-pre-line">{e.message}</span>}
                  <span className="text-sm text-ink-3">
                    {orderTime(e.at)}
                    {e.by ? ` · ${e.by}` : ''}
                  </span>
                </li>
              ))}
            </ol>
            <NoteForm orderId={order.id} />
          </FormSection>
        </div>
      </div>
    </div>
  );
}
