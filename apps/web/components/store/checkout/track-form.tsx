'use client';

import { formatPKR } from '@rp/shared';
import { orderLabel, type TrackedOrder } from '@rp/shared/checkout';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FormSection, SaveStatus, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { trackOrder } from '@/lib/checkout-client';
import { progressSteps } from '@/lib/tracking';
import { OrderProgress } from './order-progress';

/** Find an order by its number and phone, and show where it is. */
export function TrackForm() {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const result = useRef<HTMLHeadingElement>(null);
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
      return;
    }
    setErrors({});
    setOrder(res.order);
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} noValidate>
        <FormSection title="Find your order">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              id="number"
              error={errors.number}
              label="Order number"
              hint="On your order page, like RP-10532."
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              required
            />
            <TextField
              id="phone"
              error={errors.phone}
              label="Mobile number"
              hint="The one you ordered with."
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              maxLength={20}
              required
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? 'Finding your order…' : 'Track order'}
            </Button>
            <SaveStatus error={error} saved={null} />
          </div>
        </FormSection>
      </form>

      {order && (
        <section
          aria-labelledby="tracked"
          className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="tracked" ref={result} tabIndex={-1} className="font-serif text-xl font-bold">
            <span translate="no">{orderLabel(order.number)}</span> for {order.firstName}
          </h2>
          <p className="text-ink-2">
            To {order.area}, {order.city} · {formatPKR(order.totalPaisa)}
            {order.paymentMethod === 'COD' ? ', paid on delivery' : ''}
          </p>
          <OrderProgress steps={progressSteps(order)} />
          <ul className="flex flex-col gap-1 border-t border-line pt-4 text-sm">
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
        </section>
      )}
    </div>
  );
}
