'use client';

import { orderLabel, type TrackedOrder } from '@rp/shared/checkout';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SaveStatus, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { BookCover } from '@/components/store/book-cover';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { Button, buttonVariants } from '@/components/ui/button';
import { trackOrder } from '@/lib/checkout-client';
import { whatsappHref } from '@/lib/store';
import { useHydrated } from '@/lib/use-hydrated';
import { DateCard } from './date-card';
import { COVER_SHADOW } from './saved-for-later';

/**
 * Find an order by its number and phone, and show where it is on its date card. `whatsapp`: the shop's number,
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
    <div className="grid gap-9 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-[auto_1fr] lg:gap-x-[72px] lg:gap-y-10">
      <div className="min-w-0">
        <h1 className="font-serif text-[58px] leading-[1.03] font-[650] tracking-[-0.022em] text-balance max-lg:sr-only">
          Track your order
        </h1>
        <p className="text-[17px] text-ink-3 lg:mt-[18px] lg:text-[19px]">
          Enter your order number and the mobile number you ordered with.
        </p>
        <form
          ref={formRef}
          onSubmit={submit}
          noValidate
          aria-label="Find your order"
          className="mt-5 flex flex-col gap-4 lg:mt-7"
        >
          <div className="grid grid-cols-2 items-start gap-3 sm:gap-5">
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
          <SaveStatus error={error} saved={null} />
          <Button
            type="submit"
            disabled={pending || !hydrated}
            className="h-[52px] w-full text-[17px] sm:w-auto sm:self-start sm:px-8"
          >
            {pending ? 'Finding your order…' : 'Find my order'}
          </Button>
        </form>
      </div>

      <DateCard
        order={order}
        headingRef={result}
        className="mx-auto w-full max-w-[560px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-none"
      />

      {order && (
        <div className="min-w-0">
          <section aria-labelledby="tracked-books">
            <h2
              id="tracked-books"
              className="font-serif text-2xl leading-tight font-[650] tracking-tight lg:text-[27px]"
            >
              {order.items.length === 1 ? 'Your book' : 'Your books'}
            </h2>
            <ul className="mt-2">
              {order.items.map((i, n) => (
                <li
                  key={n}
                  className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-4 border-b border-line py-3"
                >
                  <div className={COVER_SHADOW}>
                    <BookCover
                      slug={i.cover.slug}
                      title={i.cover.title}
                      titleUr={i.cover.titleUr}
                      coverPath={i.cover.coverPath}
                      sizes="48px"
                      bare
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-[17.5px] leading-[1.22] font-[640] break-words">{i.title}</p>
                    <p className="text-[14.5px] text-ink-3">
                      {i.formatLabel}
                      {i.quantity > 1 ? `, ${i.quantity} copies` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          {whatsapp && (
            <a
              href={whatsappHref(
                whatsapp,
                `Hi Readers Planet, I have a question about order ${orderLabel(order.number)}: `,
              )}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: 'outline', className: 'mt-6 h-[52px] px-6 max-sm:w-full' })}
            >
              <WhatsAppGlyph className="size-[22px] text-whatsapp" />
              Ask about this order on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
            </a>
          )}
          {returnsHref && (
            <p className="mt-4 text-ink-3">
              Something wrong with your books?{' '}
              <Link href={returnsHref} className="font-bold text-ink underline underline-offset-4 hover:decoration-2">
                Read the returns policy
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
