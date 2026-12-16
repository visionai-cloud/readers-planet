import { formatPKR } from '@rp/shared';
import { orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { OrderProgress } from '@/components/store/checkout/order-progress';
import { getCustomerOrder } from '@/lib/api';
import type { SearchParams } from '@/lib/listing';
import { progressSteps } from '@/lib/tracking';

// The link carries the order's secret: keep it out of search engines and out of the Referer sent to other sites.
export const metadata: Metadata = {
  title: 'Your order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

type Props = { params: Promise<{ number: string }>; searchParams: Promise<SearchParams> };

const STATUS = {
  PENDING_CONFIRMATION: 'Waiting for us to confirm it with you',
  CONFIRMED: 'Confirmed: we’re packing your books',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Delivered',
} as const;

/** The order page a customer reaches from checkout (and later from the link we send them). */
export default async function OrderPage({ params, searchParams }: Props) {
  const number = Number((await params).number);
  const { t } = await searchParams;
  if (!Number.isInteger(number) || number < 1 || typeof t !== 'string' || !t) notFound();
  const order = await getCustomerOrder(number, t);
  if (!order) notFound();
  const firstName = order.customerName.split(' ')[0];
  const pending = order.status === 'PENDING_CONFIRMATION';

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10 lg:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl leading-tight font-bold text-balance">
          {pending ? `Thank you, ${firstName}. Your order is placed.` : `Order ${orderLabel(order.number)}`}
        </h1>
        <p className="text-ink-2">
          Order <strong translate="no">{orderLabel(order.number)}</strong> · Cash on delivery ·{' '}
          <strong className="tabular-nums">{formatPKR(order.totalPaisa)}</strong>
        </p>
        <p className="font-semibold">{STATUS[order.status]}</p>
      </div>

      {pending && (
        <section className="rounded-xl border-[1.5px] border-marigold bg-marigold-soft p-5" aria-labelledby="next">
          <h2 id="next" className="font-bold">
            One step left: we confirm it with you
          </h2>
          <p className="mt-1 text-ink-2">
            We’ll call or WhatsApp you on <span className="tabular-nums">{order.phone}</span> before we ship. Keep your
            phone close; you pay the rider when the books arrive.
          </p>
        </section>
      )}

      <section aria-labelledby="where" className="flex flex-col gap-3">
        <h2 id="where" className="font-serif text-xl font-bold">
          Where your order is
        </h2>
        <OrderProgress steps={progressSteps(order)} />
      </section>

      <section aria-labelledby="items" className="flex flex-col gap-3">
        <h2 id="items" className="font-serif text-xl font-bold">
          Your books
        </h2>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {order.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-4 px-4 py-3">
              <span className="min-w-0 break-words">
                <span className="font-semibold">{item.title}</span>
                <span className="block text-sm text-ink-3">
                  {item.formatLabel}
                  {item.quantity > 1 ? ` · ${item.quantity} × ${formatPKR(item.unitPricePaisa)}` : ''}
                </span>
              </span>
              <span className="tabular-nums">{formatPKR(item.lineTotalPaisa)}</span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-1.5 px-1">
          <div className="flex justify-between gap-4">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatPKR(order.subtotalPaisa)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Delivery</dt>
            <dd className="tabular-nums">{order.shippingPaisa === 0 ? 'Free' : formatPKR(order.shippingPaisa)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-line pt-2 text-lg font-extrabold">
            <dt>Total, paid on delivery</dt>
            <dd className="tabular-nums">{formatPKR(order.totalPaisa)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="address" className="flex flex-col gap-1">
        <h2 id="address" className="font-serif text-xl font-bold">
          Delivering to
        </h2>
        <p>{order.customerName}</p>
        <p className="text-ink-2">
          {[order.address.line1, order.address.area, order.address.city].join(', ')}
          {order.address.landmark && <span className="block">Near {order.address.landmark}</span>}
        </p>
      </section>

      <p className="text-sm text-ink-3">
        Keep this page’s link to check your order later, or track it any time with its number and your phone on{' '}
        <Link href="/track" className="underline underline-offset-4">
          Track your order
        </Link>
        .
      </p>
      <Link href="/books" className={buttonVariants({ variant: 'outline', className: 'self-start' })}>
        Keep shopping
      </Link>
    </div>
  );
}
