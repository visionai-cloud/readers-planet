import { formatPKR } from '@rp/shared';
import { firstName, orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import { CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { BankTransfer } from '@/components/store/checkout/bank-transfer';
import { OrderClaim, SaveForNextTime } from '@/components/store/checkout/order-account';
import { OrderProgress } from '@/components/store/checkout/order-progress';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { getCustomerOrder } from '@/lib/api';
import type { SearchParams } from '@/lib/listing';
import { storeConfig, whatsappHref } from '@/lib/store';
import { orderHeadline, progressSteps } from '@/lib/tracking';

// The link carries the order's secret: keep it out of search engines and out of the Referer sent to other sites.
export const metadata: Metadata = {
  title: 'Your order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

const PAYMENT = {
  COD: 'Cash on delivery',
  BANK_TRANSFER: 'Bank transfer',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa',
} as const;

type Props = { params: Promise<{ number: string }>; searchParams: Promise<SearchParams> };

/** The order page a customer reaches from checkout (and later from the link we send them). */
export default async function OrderPage({ params, searchParams }: Props) {
  const number = Number((await params).number);
  const { t } = await searchParams;
  if (!Number.isInteger(number) || number < 1 || typeof t !== 'string' || !t) notFound();
  const order = await getCustomerOrder(number, t);
  if (!order) notFound();
  const pending = order.status === 'PENDING_CONFIRMATION';
  const { whatsapp } = storeConfig();
  // Cash on delivery waits for us to confirm it with the customer: they can confirm first, on WhatsApp.
  const confirmOnWhatsApp = pending && order.paymentMethod === 'COD' && whatsapp;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10 lg:px-8">
      <WhatsAppTopic topic={`I have a question about order ${orderLabel(order.number)}`} />
      <Suspense>
        <OrderClaim number={order.number} token={t} phone={order.phone} />
      </Suspense>
      <div className="flex flex-col gap-2">
        {pending && (
          <span aria-hidden className="mb-2 inline-flex size-16 items-center justify-center rounded-full bg-ok-soft">
            <CheckIcon className="size-8 text-ok-ink" strokeWidth={2.4} />
          </span>
        )}
        <h1 className="font-serif text-3xl leading-tight font-bold text-balance">
          {pending
            ? `Thank you, ${firstName(order.customerName)}. Your order is placed.`
            : `Order ${orderLabel(order.number)}`}
        </h1>
        <p className="text-ink-2">
          Order <strong translate="no">{orderLabel(order.number)}</strong> · {PAYMENT[order.paymentMethod]} ·{' '}
          <strong className="tabular-nums">{formatPKR(order.totalPaisa)}</strong>
        </p>
        <p className="font-semibold">{orderHeadline(order)}</p>
      </div>

      {order.paymentMethod === 'BANK_TRANSFER' && order.paymentStatus !== 'PAID' && order.status !== 'CANCELLED' && (
        <BankTransfer
          number={order.number}
          token={t}
          totalPaisa={order.totalPaisa}
          accounts={order.bankAccounts}
          receiptSentAt={order.payment.receiptSentAt}
          lastRejection={order.payment.lastRejection}
          payBy={order.progress.payBy}
        />
      )}

      {confirmOnWhatsApp && (
        <section
          aria-labelledby="confirm-whatsapp"
          className="flex flex-col gap-3 rounded-xl border border-whatsapp/30 bg-ok-soft/60 p-5"
        >
          <h2 id="confirm-whatsapp" className="font-sans text-lg font-bold">
            One step left: confirm on WhatsApp
          </h2>
          <p className="text-[15px] text-ink-2">
            Confirm your order with us on WhatsApp and we can pack your books sooner. Otherwise we’ll call or WhatsApp
            you on <strong className="whitespace-nowrap text-ink">{order.phone}</strong> to confirm it before it ships.
          </p>
          <a
            href={whatsappHref(whatsapp, `Hi Readers Planet, I confirm my order ${orderLabel(order.number)}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-whatsapp px-5 font-bold text-surface hover:brightness-110"
          >
            <WhatsAppGlyph className="size-5" />
            Confirm on WhatsApp
          </a>
        </section>
      )}

      <section aria-labelledby="where" className="flex flex-col gap-3">
        <h2 id="where" className="font-serif text-xl font-bold">
          {pending ? 'What happens next' : 'Where your order is'}
        </h2>
        <OrderProgress steps={progressSteps(order, { phone: order.phone, takesReceipt: true })} />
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
          <div className="flex justify-between gap-4 border-t border-line pt-2 text-lg font-extrabold">
            <dt>
              {order.paymentMethod === 'COD'
                ? 'Total, paid on delivery'
                : order.paymentStatus === 'PAID'
                  ? 'Total, paid'
                  : 'Total, to pay by bank transfer'}
            </dt>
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

      <SaveForNextTime number={order.number} token={t} inAccount={order.inAccount} />

      <p className="text-sm text-ink-3">
        Keep this page’s link to check your order later, or track it any time with its number and your phone.
      </p>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-start">
        <Link
          href={`/track?${new URLSearchParams({ number: orderLabel(order.number) })}`}
          className={buttonVariants({ variant: 'outline', className: 'w-full sm:w-auto' })}
        >
          Track this order
        </Link>
        <Link href="/books" className="inline-flex min-h-11 items-center px-3 font-semibold hover:underline">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
