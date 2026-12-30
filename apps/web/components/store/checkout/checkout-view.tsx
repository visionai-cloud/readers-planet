'use client';

import { formatPKR } from '@rp/shared';
import { cityKey, orderRequestSchema, type CheckoutQuote } from '@rp/shared/checkout';
import { ChevronDownIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatPakistaniMobile, normalizePakistaniMobile } from '@rp/shared';
import type { AccountAddress } from '@rp/shared/account';
import { CheckboxField, SaveStatus, SelectField, TextArea, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button, buttonVariants } from '@/components/ui/button';
import { isSavedAddress } from '@/lib/account';
import { accountSend } from '@/lib/account-client';
import {
  checkoutTotal,
  codDetail,
  fetchPaymentMethods,
  giftWrapFee,
  orderBlocked,
  submitOrder,
} from '@/lib/checkout-client';
import { stepsDone } from '@/lib/checkout-steps';
import { codeForOrder } from '@/lib/discount-code';
import { useDiscountCode } from '@/lib/use-discount-code';
import { deliveryDays } from '@/lib/delivery';
import { signInHref } from '@/lib/routes';
import type { SiteLink } from '@/lib/site-links';
import { useAccount } from '@/lib/use-account';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { useBuybar } from '@/components/store/use-buybar';
import { CheckoutStep, Note, PaymentOption, type PayMethod } from './checkout-step';
import { bookCount, CheckoutSummary } from './checkout-summary';
import { DiscountCode } from './discount-code';
import { Parcel } from './parcel';
import { Trolley } from './trolley';
import { useQuote } from './use-quote';
import { useHydrated } from '@/lib/use-hydrated';

const OTHER = 'other';
/** The parcel's closing (parcel.module.css). */
const PACKING_MS = 950;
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
  const parcelRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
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
  // The order as it was placed: the page keeps showing it, packed, while the order's own page opens.
  const [placed, setPlaced] = useState<CheckoutQuote | null>(null);

  const city = form.cityChoice === OTHER ? form.otherCity.trim() : form.cityChoice;
  // A typed city is priced once typing pauses.
  const [quotedCity, setQuotedCity] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuotedCity(city), form.cityChoice === OTHER ? 500 : 0);
    return () => clearTimeout(t);
  }, [city, form.cityChoice]);
  const { code, setCode } = useDiscountCode();
  const [giftWrap, setGiftWrap] = useState(false);
  const current = useQuote(cart, ready, update, quotedCity || undefined, code, giftWrap);
  const { latest, retry, removed } = current;
  const quote = placed ?? current.quote;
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
  const [chosen, setChosen] = useState<PayMethod>('COD');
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
  if (!placed && ready && cart.length === 0) {
    return (
      <div className="mx-auto max-w-[720px] text-center">
        <h1 className="font-serif text-[34px] leading-[1.05] font-[660] tracking-[-0.022em] lg:text-[54px]">
          Checkout
        </h1>
        <Trolley lines={[]} ready lifted={null} className="mt-2.5 mb-3.5 lg:mx-auto" />
        <p className="mb-5 text-lg text-ink-3">Your cart is empty.</p>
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
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = (el: HTMLElement | null) =>
      el?.scrollIntoView({ block: 'nearest', behavior: still ? 'instant' : 'smooth' });
    const packed = new Promise((done) => setTimeout(done, still ? 0 : PACKING_MS));
    show(parcelRef.current);
    const result = await submitOrder(parsed.data);
    if (result.ok) {
      setPlaced(quote ?? latest ?? null);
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
      await packed;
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
    if (Object.keys(result.errors).length > 0) focusFirstError();
    else show(errorRef.current);
  };

  // A code that covers the whole order: nothing to pay or collect, so no way to pay is asked for.
  const nothingToPay = !!quote?.delivery && quote.totalPaisa === 0;
  const submitDisabled =
    !hydrated || pending || pricing || orderBlocked(quote) || (!codAvailable && !bankAvailable && !nothingToPay);
  // Why Place order waits, said beside it on phones (the full list is in the summary, far below).
  const waitReason = !pricing && quote && quote.problems.length > 0 ? quote.problems[0]! : null;
  // Then why the way to pay changed, or what stopped the order (both in full in the summary).
  const payFirstReason = `No cash on delivery for this number: ${bankAvailable ? 'bank transfer' : 'message us'}`;
  const barProblem = waitReason ?? (payFirst ? payFirstReason : error);
  // A city with no delivery: said at the City field too, where it was chosen.
  const cityProblem = !pricing && quote && quotedCity && !quote.delivery ? (quote.problems.at(-1) ?? null) : null;
  const done = stepsDone(
    { ...form, city },
    { delivers: cityProblem === null, payable: codAvailable || bankAvailable || nothingToPay },
  );
  const packing = pending || placed !== null;

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className="grid gap-[30px] lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start lg:gap-11 xl:grid-cols-[minmax(0,1fr)_416px] xl:gap-[72px]"
    >
      {/* Placed: phones see the parcel, which is below the form, while the order's page opens. */}
      <div className={cn('min-w-0', placed && 'max-lg:hidden')}>
        <h1 className="font-serif text-[54px] leading-[1.05] font-[660] tracking-[-0.022em] max-lg:sr-only">
          Checkout
        </h1>
        {quote && (
          <details className="group mt-4 rounded-2xl border-[1.5px] border-rose lg:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 whitespace-nowrap max-[379px]:gap-1.5 max-[379px]:px-3 [&::-webkit-details-marker]:hidden">
              <strong>Order summary</strong>
              {quote.problems.length > 0 && <span className="sr-only">: {quote.problems[0]}</span>}
              <span className="text-sm text-ink-3 max-[379px]:hidden">{bookCount(quote)}</span>
              <ChevronDownIcon
                aria-hidden
                className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180 motion-reduce:transition-none"
              />
              {/* "Rs 24,450 + delivery" goes on two lines where it has to. */}
              <strong className="ml-auto flex min-w-0 flex-wrap justify-end gap-x-1 text-right text-[15px] leading-tight tabular-nums">
                {checkoutTotal(quote)
                  .split(/ (?=\+)/)
                  .map((part) => (
                    <span key={part}>{part}</span>
                  ))}
              </strong>
            </summary>
            <ul className="flex flex-col gap-[7px] border-t border-rose px-4 pt-2.5 pb-3.5 text-[15.5px]">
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
                  <span className="shrink-0 font-semibold text-brand-ink tabular-nums">
                    −{formatPKR(quote.code.discountPaisa)}
                  </span>
                </li>
              )}
            </ul>
          </details>
        )}
        {signedIn ? (
          <p className="mt-2 text-ink-3 max-lg:mt-4">
            Signed in as <strong className="font-bold text-ink">{account.profile.name}</strong>. This order will show in
            your account.
          </p>
        ) : (
          <p className="mt-2 text-ink-3 max-lg:mt-4">
            Checking out as a guest.{' '}
            <Link href={signInHref('/checkout')} className="font-bold text-ink underline underline-offset-4">
              Sign in
            </Link>{' '}
            to use a saved address.
          </p>
        )}
        {removed > 0 && (
          <p role="status" className="mt-4 rounded-2xl bg-soft px-5 py-[15px]">
            {removed === 1 ? 'A book in your cart is' : `${removed} books in your cart are`} no longer sold, so we took{' '}
            {removed === 1 ? 'it' : 'them'} out. Check your order summary.
          </p>
        )}
        <CheckoutStep step={1} title="Your details" done={done.details}>
          <div className="grid gap-5 xl:grid-cols-2">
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
        </CheckoutStep>

        <CheckoutStep step={2} title="Delivery address" done={done.address}>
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
          <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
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
            <Note live>
              <strong className="text-ink">
                Delivery to {quote.delivery.city}:{' '}
                {quote.delivery.feePaisa === 0 ? 'free' : formatPKR(quote.delivery.feePaisa)}
              </strong>
              <br />
              Books in stock usually arrive in{' '}
              <span className="whitespace-nowrap">
                {deliveryDays(quote.delivery.etaMinDays, quote.delivery.etaMaxDays)}.
              </span>
            </Note>
          )}
        </CheckoutStep>

        <CheckoutStep step={3} title="Payment" done={done.payment}>
          {nothingToPay && (
            <Note>
              <strong className="text-ink">Nothing to pay:</strong> your code covers the whole order. We’ll call or
              WhatsApp you to confirm it before we send it.
            </Note>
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
            <p role="alert" className="font-semibold text-bad">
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
        </CheckoutStep>
      </div>

      {/* Phones: how they pay, the total and Place order stay at the foot of the screen. */}
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-20 flex items-center gap-3.5 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-10px_24px_-18px_rgb(70_20_32/0.5)] lg:hidden',
          placed && 'hidden',
        )}
      >
        <p className="min-w-0 flex-1">
          {barProblem ? (
            <span className="block text-[13px] leading-snug font-semibold text-bad">{barProblem}</span>
          ) : (
            <span className="block text-[13.5px] leading-tight text-ink-3">
              {nothingToPay ? 'Nothing to pay' : method === 'COD' ? 'Pay on delivery' : 'Pay by bank transfer'}
            </span>
          )}
          <strong className="text-xl font-extrabold tabular-nums">{quote ? checkoutTotal(quote) : '…'}</strong>
        </p>
        <Button type="submit" disabled={submitDisabled} className="min-w-[150px] text-[17px]">
          {pending ? (
            'Placing…'
          ) : (
            <>
              Place order
              {!pricing && quote?.delivery && <span className="sr-only"> · {formatPKR(quote.totalPaisa)}</span>}
            </>
          )}
        </Button>
      </div>

      <div className="min-w-0 lg:sticky lg:top-[18px]">
        <div ref={parcelRef} className="scroll-mt-20 lg:scroll-mt-[18px]">
          <Parcel
            label={{ ...form, name: form.customerName, city }}
            books={(quote?.lines ?? latest?.lines ?? []).filter((l) => !l.problem)}
            gift={giftWrap && wrapOffer !== null}
            closed={packing}
            description="Drawing: your books going into a parcel. Its label shows the name and address you type"
            className="mx-auto max-w-[400px] lg:max-w-none"
          />
        </div>
        <p aria-live="polite" className="mb-5 text-center text-[14.5px] text-balance text-ink-3 lg:mb-3.5">
          {placed
            ? 'Opening your order…'
            : pending
              ? 'Placing your order…'
              : 'Your label fills in as you type. Check it before you order.'}
        </p>
        <div className={cn(placed && 'max-lg:hidden')}>
          <CheckoutSummary
            quote={quote}
            city={quotedCity}
            retry={retry}
            codeBox={<DiscountCode quote={quote} code={code} setCode={setCode} />}
          >
            <div ref={errorRef} className="flex scroll-mb-28 flex-col gap-3 lg:scroll-mb-4">
              <SaveStatus error={error} saved={null} />
              {/* Phones have it in the bar at the foot of the screen. */}
              <Button type="submit" disabled={submitDisabled} className="text-[17px] max-lg:hidden lg:h-14">
                {pending
                  ? 'Placing your order…'
                  : pricing
                    ? 'Pricing delivery…'
                    : quote?.delivery
                      ? `Place order · ${formatPKR(quote.totalPaisa)}`
                      : 'Place order'}
              </Button>
            </div>
            {policies.length > 0 && (
              <p className="text-[14.5px] leading-snug text-ink-3">
                By placing the order you agree to our{' '}
                {policies.map((p, i) => (
                  <Fragment key={p.href}>
                    {i > 0 && ' and '}
                    <Link href={p.href} className="text-ink underline underline-offset-[3px]">
                      {p.label}
                    </Link>
                  </Fragment>
                ))}
                .
              </p>
            )}
          </CheckoutSummary>
        </div>
      </div>
    </form>
  );
}

/** A field's label with "(optional)" in lighter type (design: m-checkout.html). */
const OPTIONAL = (label: string) => (
  <>
    {label} <span className="font-medium text-ink-3">(optional)</span>
  </>
);
