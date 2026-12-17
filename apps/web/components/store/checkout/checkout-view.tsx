'use client';

import { formatPKR } from '@rp/shared';
import { cityKey, orderRequestSchema, type CheckoutQuote } from '@rp/shared/checkout';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { FormSection, SaveStatus, SelectField, TextArea, TextField } from '@/components/forms/fields';
import { focusFirstError } from '@/components/forms/form-guard';
import { Button, buttonVariants } from '@/components/ui/button';
import { fetchPaymentMethods, submitOrder } from '@/lib/checkout-client';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { useQuote } from './use-quote';

const OTHER = 'other';
const EMPTY = {
  phone: '',
  customerName: '',
  email: '',
  cityChoice: '',
  otherCity: '',
  area: '',
  line1: '',
  landmark: '',
  note: '',
};
type Form = typeof EMPTY;

const days = (min: number, max: number) => (min === max ? `${min} day${min === 1 ? '' : 's'}` : `${min}–${max} days`);

/**
 * Checkout as a guest: contact, address, then cash on delivery. Delivery is priced for the city as soon as it is
 * chosen; the order is checked again (prices, stock, delivery) when it is placed.
 */
export function CheckoutView() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const { cart, ready, update } = useCart();
  // Once per cart: submitting it twice (a double tap, a retry after a lost answer) places one order; a changed cart
  // is a new checkout.
  const cartKey = JSON.stringify(cart);
  const checkoutId = useMemo(() => (cartKey ? crypto.randomUUID() : ''), [cartKey]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [placed, setPlaced] = useState(false);

  const city = form.cityChoice === OTHER ? form.otherCity.trim() : form.cityChoice;
  // A typed city is priced once typing pauses.
  const [quotedCity, setQuotedCity] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuotedCity(city), form.cityChoice === OTHER ? 500 : 0);
    return () => clearTimeout(t);
  }, [city, form.cityChoice]);
  const { quote, retry, removed } = useQuote(cart, ready, update, quotedCity || undefined);
  // How to pay: bank transfer while the shop has an account; cash on delivery unless the city's zone doesn't allow it.
  const [bankAvailable, setBankAvailable] = useState(false);
  const loadPaymentMethods = useCallback(
    () => void fetchPaymentMethods().then((m) => setBankAvailable(m.bankAccounts.length > 0)),
    [],
  );
  useEffect(loadPaymentMethods, [loadPaymentMethods]);
  const codAvailable = quote?.delivery?.codAllowed ?? true;
  const [chosen, setChosen] = useState<'COD' | 'BANK_TRANSFER'>('COD');
  // What is offered decides first: a choice of bank transfer lapses if staff hide the last account meanwhile.
  const method = !bankAvailable ? 'COD' : !codAvailable ? 'BANK_TRANSFER' : chosen;
  // The city typed or chosen isn't priced yet: the total shown would be the old city's.
  const pricing = cityKey(city) !== cityKey(quotedCity) || (!!quotedCity && quote === undefined);
  // The city list from the first quote stays put while delivery is re-priced.
  const [cities, setCities] = useState<string[] | null>(null);
  useEffect(() => {
    if (quote && !cities) setCities(quote.cities);
  }, [quote, cities]);

  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const field = (key: Exclude<keyof Form, 'cityChoice'>) => ({
    id: key,
    value: form[key],
    onChange: set(key),
    error: errors[key],
  });

  if (placed) return <p className="py-10 text-ink-2">Opening your order…</p>;
  if (ready && cart.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 py-6">
        <p>Your cart is empty.</p>
        <Link href="/books" className={buttonVariants()}>
          Browse books
        </Link>
      </div>
    );
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = orderRequestSchema.safeParse({
      checkoutId,
      items: cart,
      customerName: form.customerName,
      phone: form.phone,
      email: form.email,
      city,
      area: form.area,
      line1: form.line1,
      landmark: form.landmark,
      note: form.note,
      paymentMethod: method,
      // The total on the button: the order is refused if it is different now.
      expectedTotalPaisa: quote?.delivery ? quote.totalPaisa : undefined,
    });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError(formRef);
      return;
    }
    setErrors({});
    setPending(true);
    const result = await submitOrder(parsed.data);
    if (result.ok) {
      setPlaced(true);
      update(() => []);
      router.replace(`/orders/${result.order.number}?t=${encodeURIComponent(result.order.token)}`);
      return;
    }
    setPending(false);
    setErrors(result.errors);
    setError(result.message);
    // The cart, delivery or how to pay changed (staff may have hidden the last bank account): check them all again.
    if (result.cartChanged) {
      retry();
      loadPaymentMethods();
    }
    focusFirstError(formRef);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="flex flex-col gap-6">
        <p className="text-sm text-ink-2">You’re checking out as a guest.</p>
        {removed > 0 && (
          <p role="status" className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
            {removed === 1 ? 'A book in your cart is' : `${removed} books in your cart are`} no longer sold, so we took{' '}
            {removed === 1 ? 'it' : 'them'} out. Check your order summary.
          </p>
        )}
        <FormSection title="Your details">
          <TextField
            {...field('phone')}
            label="Mobile number"
            hint="We’ll call or WhatsApp you to confirm the order before we ship it."
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="0300 1234567"
          />
          <TextField {...field('customerName')} label="Full name" autoComplete="name" maxLength={100} />
          <TextField
            {...field('email')}
            label="Email (optional)"
            type="email"
            autoComplete="email"
            spellCheck={false}
            maxLength={200}
          />
        </FormSection>

        <FormSection title="Delivery address">
          <SelectField
            id="cityChoice"
            label="City"
            value={form.cityChoice}
            onChange={set('cityChoice')}
            error={form.cityChoice === OTHER ? undefined : errors.city}
            autoComplete="address-level2"
            options={[
              { value: '', label: cities ? 'Choose your city' : 'Loading cities…' },
              ...(cities ?? []).map((c) => ({ value: c, label: c })),
              { value: OTHER, label: 'Other city…' },
            ]}
          />
          {form.cityChoice === OTHER && (
            <TextField
              id="otherCity"
              label="Your city"
              value={form.otherCity}
              onChange={set('otherCity')}
              error={errors.city}
              autoComplete="address-level2"
              maxLength={60}
            />
          )}
          <TextField {...field('area')} label="Area" hint="Like Gulberg III or DHA Phase 5." maxLength={100} />
          <TextField {...field('line1')} label="House, street and block" autoComplete="address-line1" maxLength={200} />
          <TextField
            {...field('landmark')}
            label="Nearby landmark (optional)"
            hint="Helps the rider find you."
            maxLength={200}
          />
        </FormSection>

        <FormSection title="Payment">
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Payment method</legend>
            <PaymentOption
              value="COD"
              checked={method === 'COD'}
              disabled={!codAvailable}
              onChange={setChosen}
              title="Cash on delivery"
              detail={
                codAvailable
                  ? 'Pay the rider when your books arrive.'
                  : `Not available in ${quote?.delivery?.city} yet: pay by bank transfer.`
              }
            />
            {bankAvailable && (
              <PaymentOption
                value="BANK_TRANSFER"
                checked={method === 'BANK_TRANSFER'}
                onChange={setChosen}
                title="Bank transfer"
                detail="Transfer the total, then send us the receipt from your order page. We ship once it arrives."
              />
            )}
          </fieldset>
          {!codAvailable && !bankAvailable && (
            <p role="alert" className="text-sm font-semibold text-bad">
              We can’t take payment for {quote?.delivery?.city} right now. Message us on WhatsApp and we’ll help.
            </p>
          )}
          <TextArea {...field('note')} label="Note for us (optional)" rows={3} maxLength={500} />
        </FormSection>
      </div>

      <Summary quote={quote} city={quotedCity} retry={retry}>
        <SaveStatus error={error} saved={null} />
        <Button
          type="submit"
          disabled={
            pending || pricing || !quote || quote.lines.every((l) => l.problem) || (!codAvailable && !bankAvailable)
          }
        >
          {pending
            ? 'Placing your order…'
            : pricing
              ? 'Pricing delivery…'
              : quote?.delivery
                ? `Place order · ${formatPKR(quote.totalPaisa)}`
                : 'Place order'}
        </Button>
      </Summary>
    </form>
  );
}

function Summary({
  quote,
  city,
  retry,
  children,
}: {
  quote: CheckoutQuote | null | undefined;
  city: string;
  retry: () => void;
  children: React.ReactNode;
}) {
  if (quote === null) {
    return (
      <aside role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-5">
        <p className="font-semibold">Prices couldn’t be loaded. Check your connection and try again.</p>
        <Button type="button" onClick={retry}>
          Try again
        </Button>
      </aside>
    );
  }
  const lines = quote?.lines ?? [];
  const books = lines.reduce((n, l) => n + (l.problem ? 0 : l.quantity), 0);
  return (
    <aside
      aria-label="Order summary"
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-6"
    >
      <h2 className="font-serif text-xl font-bold">Order summary</h2>
      {quote === undefined ? (
        <p className="text-ink-2">Loading prices…</p>
      ) : (
        <>
          <ul className="flex flex-col gap-1.5 text-sm">
            {lines.map((l) => (
              <li key={l.editionId} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">
                  {l.title}
                  {l.quantity > 1 && <span className="text-ink-3"> × {l.quantity}</span>}
                  {l.problem && <span className="block font-semibold text-bad">{l.problem}</span>}
                </span>
                <span className="tabular-nums">{formatPKR(l.unitPricePaisa * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-4 border-t border-line pt-3">
            <span>Subtotal ({books === 1 ? '1 book' : `${books} books`})</span>
            <span className="tabular-nums">{formatPKR(quote.subtotalPaisa)}</span>
          </p>
          <p className="flex justify-between gap-4">
            <span>Delivery{quote.delivery ? ` to ${quote.delivery.city}` : ''}</span>
            <span className="tabular-nums">
              {quote.delivery
                ? quote.delivery.feePaisa === 0
                  ? 'Free'
                  : formatPKR(quote.delivery.feePaisa)
                : 'Choose your city'}
            </span>
          </p>
          {quote.delivery && (
            <p className="text-sm text-ink-3">
              Usually {days(quote.delivery.etaMinDays, quote.delivery.etaMaxDays)} for books in stock.
              {quote.delivery.feePaisa > 0 && quote.delivery.freeOverPaisa != null
                ? ` Free delivery on orders over ${formatPKR(quote.delivery.freeOverPaisa)}.`
                : ''}
            </p>
          )}
          <p className="flex justify-between gap-4 border-t border-line pt-3 text-lg font-extrabold">
            <span>Total</span>
            <span className="tabular-nums">{formatPKR(quote.totalPaisa)}</span>
          </p>
          {quote.problems.map((p) => (
            <p key={p} role="alert" className="text-sm font-semibold text-bad">
              {p}{' '}
              {p === quote.problems[0] && lines.some((l) => l.problemCode) && (
                <Link href="/cart" className="underline underline-offset-4">
                  Review your cart
                </Link>
              )}
            </p>
          ))}
          {city && !quote.delivery && quote.problems.length === 0 && (
            <p className="text-sm text-ink-3">Pricing delivery…</p>
          )}
        </>
      )}
      {children}
    </aside>
  );
}

/** One way to pay, as a large tappable choice. */
function PaymentOption({
  value,
  checked,
  disabled,
  onChange,
  title,
  detail,
}: {
  value: 'COD' | 'BANK_TRANSFER';
  checked: boolean;
  disabled?: boolean;
  onChange: (value: 'COD' | 'BANK_TRANSFER') => void;
  title: string;
  detail: string;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-[10px] border-[1.5px] border-input p-4 has-[:checked]:border-ink has-[:checked]:bg-marigold-soft has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60',
      )}
    >
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        className="mt-1 size-5 shrink-0 accent-ink"
      />
      <span className="flex flex-col">
        <span className="font-bold">{title}</span>
        <span className="text-sm text-ink-2">{detail}</span>
      </span>
    </label>
  );
}
