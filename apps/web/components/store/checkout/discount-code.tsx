'use client';

import type { CheckoutQuote } from '@rp/shared/checkout';
import { formatPKR } from '@rp/shared';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { forgetCode } from '@/lib/discount-code';
import { useHydrated } from '@/lib/use-hydrated';

/**
 * "Have a discount code?" (design: m-cart.html, Checkout.dc.html): type one and apply it, see what it gives or why it
 * doesn't apply, and remove it. The code is saved beside the cart; the shop's price check decides. A code the shop
 * doesn't have is said once and forgotten, so it isn't sent again with every price check.
 */
export function DiscountCode({
  quote,
  code,
  setCode,
}: {
  quote: CheckoutQuote | null | undefined;
  code: string | null;
  setCode: (code: string | null) => void;
}) {
  const hydrated = useHydrated();
  const id = useId();
  const [typed, setTyped] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const checked = code && quote?.code?.code === code ? quote.code : null;
  useEffect(() => {
    if (checked && forgetCode(checked)) {
      setNotice(checked.problem);
      setCode(null);
    }
  }, [checked, setCode]);

  if (code) {
    return (
      <div className="flex flex-col gap-1 rounded-[10px] bg-soft px-3.5 py-3 text-sm">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Code <strong>{code}</strong>
            {checked && !checked.problem && `: ${checked.offer}`}
          </span>
          <button type="button" onClick={() => setCode(null)} className="ml-auto font-semibold underline">
            Remove<span className="sr-only"> code {code}</span>
          </button>
        </p>
        <p aria-live="polite" className={checked?.problem ? 'font-semibold text-bad' : 'text-ink-3'}>
          {!checked ? 'Checking the code…' : checked.problem}
        </p>
      </div>
    );
  }

  const apply = () => {
    if (!typed.trim()) return;
    setNotice(null);
    setCode(typed);
    setTyped('');
  };
  return (
    <details open={!!notice} className="rounded-[10px] border border-line">
      <summary className="flex min-h-12 cursor-pointer items-center px-3.5 font-semibold">
        Have a discount code?
      </summary>
      {/* Not a form: at checkout this sits inside the checkout's form, and Apply (or Enter) mustn't place the order. */}
      <div className="flex gap-2 px-3.5 pb-3.5">
        <label htmlFor={id} className="sr-only">
          Discount code
        </label>
        <input
          id={id}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            apply();
          }}
          placeholder="Code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          aria-invalid={notice ? true : undefined}
          aria-describedby={notice ? `${id}-notice` : undefined}
          className="h-11 min-w-0 flex-1 rounded-lg border-[1.5px] border-input bg-surface px-3 text-base uppercase placeholder:normal-case aria-invalid:border-bad"
        />
        {/* A press before the page's script runs would do nothing. */}
        <Button type="button" variant="outline" disabled={!hydrated} onClick={apply}>
          Apply
        </Button>
      </div>
      <p id={`${id}-notice`} role="alert" className="px-3.5 pb-3.5 text-sm font-semibold text-bad empty:hidden">
        {notice}
      </p>
    </details>
  );
}

/** The discount line in an order's totals: `Discount (SAVE10)  −Rs 250`, when a code takes something off. */
export function DiscountLine({ quote }: { quote: CheckoutQuote | null | undefined }) {
  const c = quote?.code;
  if (!c || c.problem || c.discountPaisa === 0) return null;
  return (
    <>
      <dt className="text-ink-2">Discount ({c.code})</dt>
      <dd className="text-right font-semibold text-ok tabular-nums">−{formatPKR(c.discountPaisa)}</dd>
    </>
  );
}

/** A free-delivery code applied before the city is known: delivery is free, whatever the city's fee. */
export const freeDeliveryCode = (quote: CheckoutQuote | null | undefined) =>
  quote?.code && !quote.code.problem && quote.code.kind === 'FREE_DELIVERY' ? quote.code.code : null;
