import { formatPKR } from '@rp/shared';
import { firstName, orderLabel } from '@rp/shared/checkout';
import type { Metadata } from 'next';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { BankTransfer } from '@/components/store/checkout/bank-transfer';
import { OrderClaim, SaveForNextTime } from '@/components/store/checkout/order-account';
import { OrderSteps } from '@/components/store/checkout/order-steps';
import { Parcel } from '@/components/store/checkout/parcel';
import { Slip, SlipBooks, SlipRow, SlipTitle } from '@/components/store/checkout/slip';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { getCustomerOrder } from '@/lib/api';
import { plural } from '@/lib/cart';
import type { SearchParams } from '@/lib/listing';
import { storeConfig, whatsappHref } from '@/lib/store';
import { orderHeadline, progressSteps } from '@/lib/tracking';
import { cn } from '@/lib/utils';

// The link carries the order's secret: keep it out of search engines and out of the Referer sent to other sites.
export const metadata: Metadata = {
  title: 'Your order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

const PAYMENT = {
  COD: 'cash on delivery',
  BANK_TRANSFER: 'bank transfer',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa',
} as const;
/** The same, on the parcel's round stamp. */
const STAMP: Record<keyof typeof PAYMENT, [string, string]> = {
  COD: ['Cash on', 'delivery'],
  BANK_TRANSFER: ['Bank', 'transfer'],
  JAZZCASH: ['Paid by', 'JazzCash'],
  EASYPAISA: ['Paid by', 'Easypaisa'],
};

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

  const paid = order.paymentStatus === 'PAID';
  const payByBank = order.paymentMethod === 'BANK_TRANSFER' && !paid && order.status !== 'CANCELLED';
  // Not on its way any more: no parcel to show.
  const cancelled = order.status === 'CANCELLED' || order.progress.returned;
  const stamp = STAMP[order.paymentMethod];

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-3.5 pb-8 lg:px-8 lg:pt-[30px]">
      <WhatsAppTopic topic={`I have a question about order ${orderLabel(order.number)}`} />
      <Suspense>
        <OrderClaim number={order.number} token={t} phone={order.phone} />
      </Suspense>
      <div
        className={cn(
          'grid gap-2.5 lg:gap-14',
          !cancelled && 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center',
        )}
      >
        {!cancelled && (
          <Parcel
            label={{ ...order.address, name: order.customerName, phone: order.phone }}
            description={`Drawing: your parcel, closed and stamped ${stamp.join(' ')}, with your name and address on the label`}
            closed
            short
            gift={order.giftWrap}
            stamp={stamp}
            className="mx-auto max-w-[330px] lg:order-last lg:max-w-none"
          />
        )}
        <div className="min-w-0">
          <h1 className="font-serif text-[33px] leading-[1.05] font-[660] tracking-[-0.022em] text-balance break-words lg:text-[54px]">
            {pending
              ? `Thank you, ${firstName(order.customerName)}. Your order is placed.`
              : `Order ${orderLabel(order.number)}`}
          </h1>
          <p className="mt-2.5 text-[16.5px] text-ink-3 lg:mt-4 lg:text-[18.5px]">
            Order{' '}
            <strong translate="no" className="text-ink">
              {orderLabel(order.number)}
            </strong>
            , {PAYMENT[order.paymentMethod]},{' '}
            <strong className="whitespace-nowrap text-ink tabular-nums">{formatPKR(order.totalPaisa)}</strong>
          </p>
          {/* The box below says it for an order waiting to be confirmed. */}
          {!confirmOnWhatsApp && <p className="mt-1.5 text-[17px] font-bold">{orderHeadline(order)}</p>}

          {payByBank && (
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
            <section aria-labelledby="confirm-whatsapp" className={PANEL}>
              <h2 id="confirm-whatsapp" className="font-sans text-xl font-bold">
                One step left: confirm on WhatsApp
              </h2>
              <p className="mt-2 text-ink-3">
                Confirm your order and we can pack your books sooner. Otherwise we’ll call or WhatsApp you on{' '}
                <strong className="whitespace-nowrap text-ink">{order.phone}</strong> before we ship.
              </p>
              <a
                href={whatsappHref(whatsapp, `Hi Readers Planet, I confirm my order ${orderLabel(order.number)}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ className: 'mt-[18px] h-[54px] px-[26px] text-[17px] max-lg:w-full' })}
              >
                <WhatsAppGlyph className="size-[22px]" />
                Confirm on WhatsApp
              </a>
            </section>
          )}
        </div>
      </div>

      <section aria-labelledby="where" className="mt-[42px] lg:mt-[60px]">
        <h2 id="where" className={cn(HEADING, 'mb-[22px]')}>
          {pending ? 'What happens next' : 'Where your order is'}
        </h2>
        <OrderSteps
          steps={progressSteps(order, { phone: order.phone, takesReceipt: true })}
          payOnDelivery={order.paymentMethod === 'COD'}
        />
      </section>

      <div className="mt-[42px] grid gap-10 lg:mt-[60px] lg:grid-cols-2 lg:items-start lg:gap-[72px]">
        <Slip main aria-labelledby="items" className="mx-1">
          <SlipTitle id="items">Your books</SlipTitle>
          <SlipBooks
            books={order.items.map((item) => ({
              ...item.cover,
              title: item.title,
              detail: (
                <>
                  {item.formatLabel}
                  {item.quantity > 1 && (
                    <>
                      ,{' '}
                      <span className="whitespace-nowrap">{`${item.quantity} × ${formatPKR(item.unitPricePaisa)}`}</span>
                    </>
                  )}
                </>
              ),
              amount: formatPKR(item.lineTotalPaisa),
            }))}
          />
          <dl className="mt-[9px]">
            <SlipRow
              label={`Subtotal (${plural(
                order.items.reduce((n, item) => n + item.quantity, 0),
                'book',
              )})`}
            >
              {formatPKR(order.subtotalPaisa)}
            </SlipRow>
            <SlipRow label={`Delivery to ${order.address.city}`}>
              {order.shippingPaisa === 0 ? 'Free' : formatPKR(order.shippingPaisa)}
            </SlipRow>
            {order.giftWrap && (
              <SlipRow label="Gift wrap">{order.giftWrapPaisa ? formatPKR(order.giftWrapPaisa) : 'Free'}</SlipRow>
            )}
            {order.discountPaisa > 0 && (
              <SlipRow label={`Discount${order.discountCode ? ` (${order.discountCode})` : ''}`} look="saving">
                −{formatPKR(order.discountPaisa)}
              </SlipRow>
            )}
            <SlipRow
              label={
                order.paymentMethod === 'COD'
                  ? 'Total, paid on delivery'
                  : paid
                    ? 'Total, paid'
                    : 'Total, to pay by bank transfer'
              }
              look="total"
            >
              {formatPKR(order.totalPaisa)}
            </SlipRow>
          </dl>
        </Slip>

        <section aria-labelledby="address" className="min-w-0">
          <h2 id="address" className={HEADING}>
            Delivering to
          </h2>
          <address className="mt-3.5 text-lg leading-[1.55] break-words not-italic">
            <strong className="block font-bold">{order.customerName}</strong>
            <span className="block">{order.address.line1}</span>
            <span className="block">
              {order.address.area}, {order.address.city}
            </span>
            {order.address.landmark && <span className="block">Near {order.address.landmark}</span>}
            <span className="block">{order.phone}</span>
          </address>
          <p className="my-[22px] text-ink-3">
            Keep this page’s link to check your order later, or track it any time with its number and your phone.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/track?${new URLSearchParams({ number: orderLabel(order.number) })}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              Track this order
            </Link>
            <Link href="/books" className={buttonVariants({ variant: 'outline' })}>
              Keep shopping
            </Link>
          </div>
          <SaveForNextTime number={order.number} token={t} inAccount={order.inAccount} />
        </section>
      </div>
    </div>
  );
}

const HEADING = 'font-serif text-[26px] leading-tight font-[650] tracking-[-0.014em] lg:text-[32px]';
const PANEL = 'mt-5 rounded-[22px] bg-soft p-5 lg:mt-[26px] lg:px-7 lg:pt-6 lg:pb-[26px]';
