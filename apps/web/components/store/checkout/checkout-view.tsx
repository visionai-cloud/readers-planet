'use client';

import { formatPKR } from '@rp/shared';
import { cityKey, orderRequestSchema, type CheckoutQuote } from '@rp/shared/checkout';
import { ChevronDownIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatPakistaniMobile, normalizePakistaniMobile } from '@rp/shared';
import type { AccountAddress } from '@rp/shared/account';
import { CheckboxField, FormSection, SaveStatus, SelectField, TextArea, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { BookCover } from '@/components/store/book-cover';
import { Button, buttonVariants } from '@/components/ui/button';
import { isSavedAddress } from '@/lib/account';
import { cartSavings } from '@/lib/cart';
import { editionLabel } from '@/lib/edition';
import { accountSend } from '@/lib/account-client';
import {
  checkoutTotal,
  codDetail,
  fetchPaymentMethods,
  giftWrapFee,
  orderBlocked,
  submitOrder,
} from '@/lib/checkout-client';
import { codeForOrder } from '@/lib/discount-code';
import { useDiscountCode } from '@/lib/use-discount-code';
import { deliveryDays } from '@/lib/delivery';
import { signInHref } from '@/lib/routes';
import type { SiteLink } from '@/lib/site-links';
import { useAccount } from '@/lib/use-account';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { useBuybar } from '@/components/store/use-buybar';
import { DiscountCode } from './discount-code';
import { useQuote } from './use-quote';
import { useHydrated } from '@/lib/use-hydrated';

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

/**
 * Checkout: contact, address, then how to pay. Delivery is priced for the city as soon as it is chosen; the order is
 * checked again (prices, stock, delivery) when it is placed. Signed in, the form starts from the customer's details
 * and default address, the order shows in their account, and a new address can be saved to it. `policies`: the
 * published terms and returns pages, for the line under Place order (none until published).
 */
export function CheckoutView({ policies = [] }: { policies?: SiteLink[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const { cart, ready, update } = useCart();
  // Once per cart: submitting it twice (a double tap, a retry after a lost answer) places one order; a changed cart
  // is a new checkout.
  const cartKey = JSON.stringify(cart);
  const checkoutId = useMemo(() => (cartKey ? crypto.randomUUID() : ''), [cartKey]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const [placed, setPlaced] = useState(false);

  const city = form.cityChoice === OTHER ? form.otherCity.trim() : form.cityChoice;
  // A typed city is priced once typing pauses.
  const [quotedCity, setQuotedCity] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuotedCity(city), form.cityChoice === OTHER ? 500 : 0);
    return () => clearTimeout(t);
  }, [city, form.cityChoice]);
  const { code, setCode } = useDiscountCode();
  const [giftWrap, setGiftWrap] = useState(false);
  const { quote, latest, retry, removed } = useQuote(cart, ready, update, quotedCity || undefined, code, giftWrap);
  // Gift wrap, while the shop offers it: from the last quote, so the box stays put while a new total loads.
  const wrapOffer = (quote ?? latest)?.giftWrap ?? null;
  // How to pay: bank transfer while the shop has an account; cash on delivery unless the city's zone doesn't allow it.
  const [bankAvailable, setBankAvailable] = useState(false);
  const loadPaymentMethods = useCallback(
    () => void fetchPaymentMethods().then((m) => setBankAvailable(m.bankAccounts.length > 0)),
    [],
  );
  useEffect(loadPaymentMethods, [loadPaymentMethods]);
  // The number the shop refused cash on delivery for (parcels to it came back): it pays first. Only that number: the
  // API checks whichever is sent.
  const [payFirstFor, setPayFirstFor] = useState<string | null>(null);
  const payFirst = payFirstFor !== null && normalizePakistaniMobile(form.phone) === payFirstFor;
  const cityTakesCod = quote?.delivery?.codAllowed ?? true;
  const codAvailable = cityTakesCod && !payFirst;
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

  // A signed-in customer's saved addresses, once.
  const account = useAccount();
  const [saved, setSaved] = useState<AccountAddress[] | null>(null);
  useEffect(() => {
    if (account.status !== 'signed-in' || saved) return;
    let live = true;
    void fetch('/api/v1/account/addresses', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<{ addresses: AccountAddress[] }>) : { addresses: [] }))
      .catch(() => ({ addresses: [] }))
      .then((r) => live && setSaved(r.addresses));
    return () => {
      live = false;
    };
  }, [account.status, saved]);
  const fillAddress = useCallback(
    (a: AccountAddress) => {
      const known = (cities ?? []).find((c) => cityKey(c) === cityKey(a.city));
      setForm((f) => ({
        ...f,
        customerName: a.recipientName,
        phone: formatPakistaniMobile(a.phone),
        cityChoice: known ?? OTHER,
        otherCity: known ? '' : a.city,
        area: a.area,
        line1: a.line1,
        landmark: a.landmark ?? '',
      }));
    },
    [cities],
  );
  // The form starts from the customer's details and default address, once both are known, if nothing is typed yet.
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (prefilled || account.status !== 'signed-in' || !saved || !cities) return;
    setPrefilled(true);
    if (JSON.stringify(form) !== JSON.stringify(EMPTY)) return;
    const { profile } = account;
    setForm((f) => ({
      ...f,
      customerName: profile.name,
      phone: profile.phone ? formatPakistaniMobile(profile.phone) : '',
      email: profile.email,
    }));
    const first = saved.find((a) => a.isDefault) ?? saved[0];
    if (first) fillAddress(first);
  }, [prefilled, account, saved, cities, form, fillAddress]);
  const [saveAddress, setSaveAddress] = useState(true);
  const signedIn = account.status === 'signed-in';
  const newAddress =
    signedIn &&
    saved !== null &&
    !!form.line1.trim() &&
    !isSavedAddress(saved, { city, area: form.area, line1: form.line1 });

  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const field = (key: Exclude<keyof Form, 'cityChoice'>) => ({
    id: key,
    value: form[key],
    onChange: set(key),
    error: errors[key],
  });

  // The Place order bar shows on phones while the form does.
  useBuybar(!placed && !(ready && cart.length === 0));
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
      // Only a code that applies: the total shown includes it.
      code: codeForOrder(quote),
      // Only while offered: a box ticked before the shop stopped offering it is dropped with the box.
      giftWrap: giftWrap && wrapOffer !== null,
    });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setErrors({});
    setPending(true);
    const result = await submitOrder(parsed.data);
    if (result.ok) {
      setPlaced(true);
      // A new address the customer chose to keep: saved before leaving; the order stands whatever happens to it.
      if (newAddress && saveAddress) {
        const d = parsed.data;
        await accountSend('POST', 'addresses', {
          label: null,
          recipientName: d.customerName,
          phone: d.phone,
          city: d.city,
          area: d.area,
          line1: d.line1,
          landmark: d.landmark,
          isDefault: saved?.length === 0,
        });
      }
      update(() => []);
      setCode(null);
      router.replace(`/orders/${result.order.number}?t=${encodeURIComponent(result.order.token)}`);
      return;
    }
    setPending(false);
    setErrors(result.errors);
    setError(result.message);
    // Cash on delivery is off for this number: bank transfer is chosen for the next try (if the shop takes it now).
    if (result.payFirst) {
      setPayFirstFor(parsed.data.phone);
      loadPaymentMethods();
    }
    // The cart, delivery or how to pay changed (staff may have hidden the last bank account): check them all again.
    if (result.cartChanged) {
      retry();
      loadPaymentMethods();
    }
    focusFirstError();
  };

  // A code that covers the whole order: nothing to pay or collect, so no way to pay is asked for.
  const nothingToPay = !!quote?.delivery && quote.totalPaisa === 0;
  const submitDisabled =
    !hydrated || pending || pricing || orderBlocked(quote) || (!codAvailable && !bankAvailable && !nothingToPay);
  // Why Place order waits, said beside it on phones (the full list is in the summary, far below).
  const waitReason = !pricing && quote && quote.problems.length > 0 ? quote.problems[0]! : null;
  // A city with no delivery: said at the City field too, where it was chosen.
  const cityProblem = !pricing && quote && quotedCity && !quote.delivery ? (quote.problems.at(-1) ?? null) : null;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="flex flex-col gap-6 pb-20 lg:pb-0">
        {quote && (
          <details className="group rounded-xl border border-line bg-surface lg:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 whitespace-nowrap [&::-webkit-details-marker]:hidden">
              <strong>Order summary</strong>
              {quote.problems.length > 0 && <span className="sr-only">: {quote.problems[0]}</span>}
              <span className="text-sm text-ink-3">{bookCount(quote)}</span>
              <ChevronDownIcon
                aria-hidden
                className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180"
              />
              <strong className="ml-auto text-[15px] tabular-nums">{checkoutTotal(quote)}</strong>
            </summary>
            <ul className="flex flex-col gap-1.5 border-t border-line px-4 py-3 text-sm">
              {quote.lines.map((l) => (
                <li key={l.editionId} className="flex justify-between gap-3">
                  <span className="min-w-0">
                    {l.title}
                    {l.quantity > 1 && ` × ${l.quantity}`}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatPKR(l.unitPricePaisa * l.quantity)}</span>
                </li>
              ))}
              {quote.giftWrap?.chosen && (
                <li className="flex justify-between gap-3">
                  <span>Gift wrap</span>
                  <span className="shrink-0 tabular-nums">{giftWrapFee(quote.giftWrap.feePaisa)}</span>
                </li>
              )}
              {quote.code && !quote.code.problem && quote.code.discountPaisa > 0 && (
                <li className="flex justify-between gap-3">
                  <span>Discount ({quote.code.code})</span>
                  <span className="shrink-0 font-semibold text-ok tabular-nums">
                    −{formatPKR(quote.code.discountPaisa)}
                  </span>
                </li>
              )}
            </ul>
          </details>
        )}
        {signedIn ? (
          <p className="text-sm text-ink-2">
            Signed in as <strong className="font-semibold text-ink">{account.profile.name}</strong>. This order will
            show in your account.
          </p>
        ) : (
          <p className="text-sm text-ink-2">
            Checking out as a guest.{' '}
            <Link href={signInHref('/checkout')} className="font-semibold text-ink underline">
              Sign in
            </Link>{' '}
            to use a saved address.
          </p>
        )}
        {removed > 0 && (
          <p role="status" className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
            {removed === 1 ? 'A book in your cart is' : `${removed} books in your cart are`} no longer sold, so we took{' '}
            {removed === 1 ? 'it' : 'them'} out. Check your order summary.
          </p>
        )}
        <FormSection title="Your details" step={1} className={FLAT_ON_PHONES}>
          <div className="grid gap-5 lg:grid-cols-2">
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
          </div>
          <TextField
            {...field('email')}
            label={OPTIONAL('Email')}
            type="email"
            autoComplete="email"
            spellCheck={false}
            maxLength={200}
          />
        </FormSection>

        <FormSection title="Delivery address" step={2} className={FLAT_ON_PHONES}>
          {saved && saved.length > 1 && (
            <SelectField
              id="savedAddress"
              label="Saved address"
              defaultValue=""
              onChange={(e) => {
                const a = saved.find((x) => x.id === e.target.value);
                if (a) fillAddress(a);
              }}
              options={[
                { value: '', label: 'Choose one to fill the form' },
                ...saved.map((a) => ({
                  value: a.id,
                  label: `${a.label ? `${a.label}: ` : ''}${a.line1}, ${a.area}, ${a.city}`,
                })),
              ]}
            />
          )}
          <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
            <div className="flex flex-col gap-5">
              <SelectField
                id="cityChoice"
                label="City"
                value={form.cityChoice}
                onChange={set('cityChoice')}
                error={form.cityChoice === OTHER ? undefined : (errors.city ?? cityProblem ?? undefined)}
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
                  error={errors.city ?? cityProblem ?? undefined}
                  autoComplete="address-level2"
                  maxLength={60}
                />
              )}
            </div>
            <TextField {...field('area')} label="Area" hint="Like Gulberg III or DHA Phase 5." maxLength={100} />
          </div>
          <TextField {...field('line1')} label="House, street and block" autoComplete="address-line1" maxLength={200} />
          <TextField
            {...field('landmark')}
            label={OPTIONAL('Nearby landmark')}
            hint="Helps the rider find you."
            placeholder="Like near Emporium Mall"
            maxLength={200}
          />
          {newAddress && (
            <CheckboxField
              id="saveAddress"
              label="Save this address to my account"
              checked={saveAddress}
              onChange={(e) => setSaveAddress(e.target.checked)}
            />
          )}
          {quote?.delivery && !pricing && (
            <p aria-live="polite" className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
              <strong>
                Delivery to {quote.delivery.city}:{' '}
                {quote.delivery.feePaisa === 0 ? 'free' : formatPKR(quote.delivery.feePaisa)}
              </strong>
              <br />
              Books in stock usually arrive in {deliveryDays(quote.delivery.etaMinDays, quote.delivery.etaMaxDays)}.
            </p>
          )}
        </FormSection>

        <FormSection title="Payment" step={3} className={FLAT_ON_PHONES}>
          {nothingToPay && (
            <p className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
              <strong>Nothing to pay:</strong> your code covers the whole order. We’ll call or WhatsApp you to confirm
              it before we send it.
            </p>
          )}
          <fieldset className={cn('flex flex-col gap-3', nothingToPay && 'hidden')}>
            <legend className="sr-only">Payment method</legend>
            <PaymentOption
              value="COD"
              checked={method === 'COD'}
              disabled={!codAvailable}
              onChange={setChosen}
              title="Cash on delivery"
              detail={codDetail({ available: codAvailable, cityTakesCod, city: quote?.delivery?.city })}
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
          {!codAvailable && !bankAvailable && !nothingToPay && (
            <p role="alert" className="text-sm font-semibold text-bad">
              {cityTakesCod
                ? 'We can’t take payment for this number right now.'
                : `We can’t take payment for ${quote?.delivery?.city} right now.`}{' '}
              Message us on WhatsApp and we’ll help.
            </p>
          )}
          {wrapOffer && (
            <CheckboxField
              id="giftWrap"
              label={`Gift wrap this order (${wrapOffer.feePaisa ? formatPKR(wrapOffer.feePaisa) : 'free'})`}
              checked={giftWrap}
              onChange={(e) => setGiftWrap(e.target.checked)}
            />
          )}
          <TextArea
            {...field('note')}
            label={OPTIONAL('Note for us')}
            placeholder="Like call after 5 pm"
            rows={3}
            maxLength={500}
          />
        </FormSection>
      </div>

      {/* Phones: how they pay, the total and Place order stay at the foot of the screen. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-6px_16px_color-mix(in_srgb,var(--color-ink)_6%,transparent)] lg:hidden">
        <p className="min-w-0 flex-1">
          {waitReason ? (
            <span className="block text-[13px] leading-snug font-semibold text-bad">{waitReason}</span>
          ) : payFirst ? (
            // Why the way to pay changed, where phones see it (the full message is beside the summary's button).
            <span className="block text-[13px] leading-snug font-semibold text-bad">
              {bankAvailable
                ? 'No cash on delivery for this number: bank transfer'
                : 'No cash on delivery for this number: message us'}
            </span>
          ) : (
            <span className="block text-[13px] text-ink-3">
              {nothingToPay ? 'Nothing to pay' : method === 'COD' ? 'Pay on delivery' : 'Pay by bank transfer'}
            </span>
          )}
          <strong className="text-lg tabular-nums">{quote ? checkoutTotal(quote) : '…'}</strong>
        </p>
        <Button type="submit" disabled={submitDisabled} className="min-w-[150px]">
          {pending ? 'Placing…' : 'Place order'}
        </Button>
      </div>

      <Summary
        quote={quote}
        city={quotedCity}
        retry={retry}
        codeBox={<DiscountCode quote={quote} code={code} setCode={setCode} />}
      >
        <SaveStatus error={error} saved={null} />
        <Button type="submit" disabled={submitDisabled}>
          {pending
            ? 'Placing your order…'
            : pricing
              ? 'Pricing delivery…'
              : quote?.delivery
                ? `Place order · ${formatPKR(quote.totalPaisa)}`
                : 'Place order'}
        </Button>
        {policies.length > 0 && (
          <p className="text-[13px] text-ink-3">
            By placing the order you agree to our{' '}
            {policies.map((p, i) => (
              <Fragment key={p.href}>
                {i > 0 && ' and '}
                <Link href={p.href} className="text-ink underline">
                  {p.label}
                </Link>
              </Fragment>
            ))}
            .
          </p>
        )}
      </Summary>
    </form>
  );
}

/** A field's label with "(optional)" in lighter type (design: m-checkout.html). */
const OPTIONAL = (label: string) => (
  <>
    {label} <span className="font-normal text-ink-3">(optional)</span>
  </>
);

function Summary({
  quote,
  city,
  retry,
  codeBox,
  children,
}: {
  quote: CheckoutQuote | null | undefined;
  city: string;
  retry: () => void;
  codeBox: React.ReactNode;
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
  const saved = cartSavings(lines.filter((l) => !l.problem));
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
          <ul className="flex flex-col gap-3 text-sm">
            {lines.map((l) => (
              <li key={l.editionId} className="flex gap-3">
                <span className="w-9 shrink-0">
                  <BookCover
                    slug={l.slug}
                    title={l.title}
                    titleUr={l.titleUr}
                    coverPath={l.coverPath}
                    sizes="36px"
                    bare
                  />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold break-words">{l.title}</span>
                  <span className="text-ink-3">
                    {[editionLabel(l.format, l.languageCode), l.quantity > 1 ? `qty ${l.quantity}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {l.problem && <span className="font-semibold text-bad">{l.problem}</span>}
                </span>
                <span className="tabular-nums">{formatPKR(l.unitPricePaisa * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-4 border-t border-line pt-3">
            <span>Subtotal ({books === 1 ? '1 book' : `${books} books`})</span>
            <span className="tabular-nums">{formatPKR(quote.subtotalPaisa)}</span>
          </p>
          {saved > 0 && (
            <p className="flex justify-between gap-4">
              <span>You save</span>
              <span className="font-semibold text-bad tabular-nums">{formatPKR(saved)}</span>
            </p>
          )}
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
              Usually {deliveryDays(quote.delivery.etaMinDays, quote.delivery.etaMaxDays)} for books in stock.
              {quote.delivery.feePaisa > 0 && quote.delivery.freeOverPaisa != null
                ? ` Free delivery on orders over ${formatPKR(quote.delivery.freeOverPaisa)}.`
                : ''}
            </p>
          )}
          {quote.giftWrap?.chosen && (
            <p className="flex justify-between gap-4">
              <span>Gift wrap</span>
              <span className="tabular-nums">{giftWrapFee(quote.giftWrap.feePaisa)}</span>
            </p>
          )}
          {quote.code && !quote.code.problem && quote.code.discountPaisa > 0 && (
            <p className="flex justify-between gap-4">
              <span>Discount ({quote.code.code})</span>
              <span className="font-semibold text-ok tabular-nums">−{formatPKR(quote.code.discountPaisa)}</span>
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
      {/* Outside the prices: it stays while they reload, keeping what is typed and what it said. */}
      {quote !== null && codeBox}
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

/** Checkout's sections on phones: one flat column, as in the design (m-checkout.html), not boxed. */
const FLAT_ON_PHONES = 'max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0';

const bookCount = (quote: CheckoutQuote) => {
  const n = quote.lines.reduce((sum, l) => sum + (l.problem ? 0 : l.quantity), 0);
  return n === 1 ? '1 book' : `${n} books`;
};
