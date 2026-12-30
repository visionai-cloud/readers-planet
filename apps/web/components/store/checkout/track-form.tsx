'use client';

import { orderLabel, type TrackedOrder } from '@rp/shared/checkout';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SaveStatus, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { trackOrder } from '@/lib/checkout-client';
import { whatsappHref } from '@/lib/store';
import { orderHeadline, progressSteps, trackSummary } from '@/lib/tracking';
import { cn } from '@/lib/utils';
import { OrderProgress } from './order-progress';
import { useHydrated } from '@/lib/use-hydrated';

/**
 * Find an order by its number and phone, and show where it is (design: m-track.html). `whatsapp`: the shop's number,
 * for Ask about this order; `returnsHref`: the returns page, once published.
 */
export function TrackForm({
  number,
  whatsapp,
  returnsHref,
}: {
  number?: string;
  whatsapp?: string | null;
  returnsHref?: string | null;
}) {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const result = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  // The order found takes focus once it is on the page (not in the next frame, which can come before React renders it).
  useEffect(() => {
    if (order) result.current?.focus();
  }, [order]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const res = await trackOrder(String(form.get('number')), String(form.get('phone')));
    setPending(false);
    if (!res.ok) {
      setOrder(null);
      setError(res.message);
      setErrors(res.errors);
      focusFirstError();
      return;
    }
    setErrors({});
    setOrder(res.order);
  };

  return (
    <div className="flex flex-col gap-6">
      <form
        ref={formRef}
        onSubmit={submit}
        noValidate
        aria-label="Find your order"
        className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-6"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:gap-5">
          <div className="grid grid-cols-2 gap-2 sm:gap-5 lg:flex-1">
            <TextField
              id="number"
              error={errors.number}
              label="Order number"
              defaultValue={number}
              placeholder="RP-10532"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              required
            />
            <TextField
              id="phone"
              error={errors.phone}
              label="Mobile number"
              placeholder="0300 1234567"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              maxLength={20}
              required
            />
          </div>
          <Button
            type="submit"
            variant="dark"
            disabled={pending || !hydrated}
            className="w-full sm:w-auto sm:self-start sm:px-8 lg:h-(--field-height) lg:self-end"
          >
            {pending ? 'Finding your order…' : 'Find my order'}
          </Button>
        </div>
        <SaveStatus error={error} saved={null} />
      </form>

      {order && (
        <section aria-labelledby="tracked" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 id="tracked" ref={result} tabIndex={-1} className="font-serif text-[26px] leading-tight font-bold">
                Order <span translate="no">{orderLabel(order.number)}</span>
              </h2>
              <span
                className={cn(
                  'inline-flex h-6 items-center rounded-md px-2 text-xs font-bold',
                  order.status === 'CANCELLED' ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok-ink',
                )}
              >
                {orderHeadline(order)}
              </span>
            </div>
            <p className="text-sm text-ink-2">{trackSummary(order)}</p>
          </div>
          <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6">
            <OrderProgress steps={progressSteps(order)} wide />
            <div className="grid gap-4 border-t border-line pt-4 text-sm lg:grid-cols-2">
              <div className="flex flex-col gap-1">
                <h3 className="font-sans text-sm font-bold">Books</h3>
                <ul className="flex flex-col gap-1">
                  {order.items.map((i, n) => (
                    <li key={n}>
                      {i.title}
                      <span className="text-ink-3">
                        {' '}
                        · {i.formatLabel}
                        {i.quantity > 1 ? ` · ${i.quantity} copies` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-sans text-sm font-bold">Delivering to</h3>
                <p>
                  {order.firstName}, {order.area}, {order.city}
                </p>
              </div>
            </div>
          </div>
          {whatsapp && (
            <a
              href={whatsappHref(
                whatsapp,
                `Hi Readers Planet, I have a question about order ${orderLabel(order.number)}: `,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-whatsapp px-5 font-bold text-surface hover:brightness-110"
            >
              Ask about this order on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
            </a>
          )}
          {returnsHref && (
            <p className="text-sm text-ink-2">
              Something wrong with your books?{' '}
              <Link href={returnsHref} className="font-semibold text-ink underline">
                Read the returns policy
              </Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
