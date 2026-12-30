import { formatPKR } from '@rp/shared';
import type { CheckoutQuote } from '@rp/shared/checkout';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cartSavings, plural } from '@/lib/cart';
import { giftWrapFee } from '@/lib/checkout-client';
import { deliveryDays } from '@/lib/delivery';
import { editionLabel } from '@/lib/edition';
import { DiscountLine } from './discount-code';
import { Slip, SlipBooks, SlipRow, SlipTitle } from './slip';

/** Checkout's order on its slip: the books, the sums, anything in the way, then a code and Place order (`children`). */
export function CheckoutSummary({
  quote,
  city,
  retry,
  codeBox,
  children,
}: {
  quote: CheckoutQuote | null | undefined;
  city: string;
  retry: () => void;
  codeBox: ReactNode;
  children: ReactNode;
}) {
  if (quote === null) {
    return (
      <Slip role="alert" className="mx-1">
        <p className="mb-3 font-semibold">Prices couldn’t be loaded. Check your connection and try again.</p>
        <Button type="button" onClick={retry}>
          Try again
        </Button>
      </Slip>
    );
  }
  const lines = quote?.lines ?? [];
  const saved = cartSavings(lines.filter((l) => !l.problem));
  return (
    <Slip aria-label="Order summary" className="mx-1">
      <SlipTitle
        end={
          <Link href="/cart" className="inline-flex min-h-11 items-center font-[650] underline underline-offset-4">
            Edit cart
          </Link>
        }
      >
        Order summary
      </SlipTitle>
      {quote === undefined ? (
        <p className="my-2.5 text-ink-3">Loading prices…</p>
      ) : (
        <>
          <SlipBooks
            books={lines.map((l) => ({
              ...l,
              detail: [editionLabel(l.format, l.languageCode), l.quantity > 1 ? `${l.quantity} copies` : null]
                .filter(Boolean)
                .join(', '),
              amount: formatPKR(l.unitPricePaisa * l.quantity),
            }))}
          />
          <dl className="mt-[9px] mb-2.5">
            <SlipRow label={`Subtotal (${bookCount(quote)})`}>{formatPKR(quote.subtotalPaisa)}</SlipRow>
            {saved > 0 && (
              <SlipRow label="You save" look="saving">
                {formatPKR(saved)}
              </SlipRow>
            )}
            {quote.delivery ? (
              <SlipRow label={`Delivery to ${quote.delivery.city}`}>
                {quote.delivery.feePaisa === 0 ? 'Free' : formatPKR(quote.delivery.feePaisa)}
              </SlipRow>
            ) : (
              <SlipRow label="Delivery" look="quiet">
                {city && quote.problems.length === 0 ? 'Pricing delivery…' : 'Choose your city'}
              </SlipRow>
            )}
            {quote.giftWrap?.chosen && <SlipRow label="Gift wrap">{giftWrapFee(quote.giftWrap.feePaisa)}</SlipRow>}
            <DiscountLine quote={quote} />
            <SlipRow label="Total" look="total">
              {formatPKR(quote.totalPaisa)}
            </SlipRow>
          </dl>
          {quote.delivery && (
            <p className="mb-3 text-[14.5px] leading-snug text-ink-3">
              Usually {deliveryDays(quote.delivery.etaMinDays, quote.delivery.etaMaxDays)} for books in stock.
              {quote.delivery.feePaisa > 0 && quote.delivery.freeOverPaisa != null
                ? ` Free delivery on orders over ${formatPKR(quote.delivery.freeOverPaisa)}.`
                : ''}
            </p>
          )}
          {quote.problems.map((p) => (
            <p key={p} role="alert" className="mb-3 font-semibold text-bad">
              {p}{' '}
              {p === quote.problems[0] && lines.some((l) => l.problemCode) && (
                <Link href="/cart" className="underline underline-offset-4">
                  Review your cart
                </Link>
              )}
            </p>
          ))}
        </>
      )}
      {/* Outside the prices: it stays while they reload, keeping what is typed and what it said. */}
      {codeBox}
      <div className="mt-[18px] flex flex-col gap-3">{children}</div>
    </Slip>
  );
}

export const bookCount = (quote: CheckoutQuote) =>
  plural(
    quote.lines.reduce((sum, l) => sum + (l.problem ? 0 : l.quantity), 0),
    'book',
  );
