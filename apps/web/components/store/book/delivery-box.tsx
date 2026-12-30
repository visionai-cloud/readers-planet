'use client';

import { formatPKR } from '@rp/shared';
import type { CheckoutQuote } from '@rp/shared/checkout';
import { BanknoteIcon, ChevronDownIcon, PhoneIcon, TruckIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { fetchQuote } from '@/lib/checkout-client';
import { deliveryDays } from '@/lib/delivery';

const CITY_KEY = 'rp.city';
/** Any city the delivery zones don't name: priced by the zone for everywhere else. */
const ELSEWHERE = 'Elsewhere in Pakistan';
const readCity = () => {
  try {
    return window.localStorage.getItem(CITY_KEY) ?? '';
  } catch {
    return '';
  }
};
const saveCity = (city: string) => {
  try {
    window.localStorage.setItem(CITY_KEY, city);
  } catch {
    /* only for this page view */
  }
};

/**
 * Delivery for this book (design: the note under Add to cart): cash on delivery, the free-delivery threshold, and,
 * for the shopper's city, the fee and days, priced by the same quote as checkout. The city is remembered in this
 * browser. `returns` links the returns policy once it is published.
 */
export function DeliveryBox({
  editionId,
  free: anywhere,
  returns,
}: {
  editionId: string;
  /** Before a city is chosen: what may be promised anywhere (lib/delivery.ts freeDelivery). */
  free: { overPaisa: number; everywhere: boolean } | null;
  returns: { days: number; href: string } | null;
}) {
  const id = useId();
  const [cities, setCities] = useState<string[]>([]);
  const [city, setCity] = useState('');
  const [quote, setQuote] = useState<CheckoutQuote | null | undefined>(undefined);
  const [changing, setChanging] = useState(false);
  // After a city is chosen, focus moves to "change city" (the select it was on is replaced by the fee).
  const changeButton = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (chosen && quote?.delivery) changeButton.current?.focus();
  }, [chosen, quote]);

  useEffect(() => {
    const saved = readCity();
    setCity(saved);
    let live = true;
    void fetchQuote([{ editionId, quantity: 1 }], saved || undefined).then((q) => {
      if (!live) return;
      setCities(q?.cities ?? []);
      setQuote(q);
    });
    return () => {
      live = false;
    };
  }, [editionId]);

  const choose = (next: string) => {
    setCity(next);
    saveCity(next);
    setChanging(false);
    setChosen(true);
    setQuote(undefined);
    void fetchQuote([{ editionId, quantity: 1 }], next || undefined).then(setQuote);
  };

  const delivery = quote?.delivery;
  const cod = delivery ? delivery.codAllowed : true;
  // With a city, its own zone's threshold or none; before one, only what holds (or "in some cities").
  const freeNote = delivery
    ? delivery.freeOverPaisa != null
      ? `Free delivery over ${formatPKR(delivery.freeOverPaisa)}`
      : ''
    : anywhere
      ? `Free delivery over ${formatPKR(anywhere.overPaisa)}${anywhere.everywhere ? '' : ' in some cities'}`
      : '';

  return (
    <div className="divide-y divide-brand/12 rounded-[20px] bg-soft px-4 py-1 text-[15.5px] text-ink-3 lg:px-5 lg:py-1.5">
      <Line icon={BanknoteIcon}>
        <strong className="block text-ink">
          {cod ? 'Pay in cash when it arrives' : `Pay by bank transfer in ${delivery!.city}`}
        </strong>
        {freeNote}
      </Line>
      <Line icon={TruckIcon}>
        {/* Reserves the city row's height before the cities load, so nothing below moves. */}
        <div aria-live="polite" className="min-h-[72px] content-center">
          {cities.length > 0 &&
            (delivery && !changing ? (
              <p>
                <strong className="block text-ink">
                  {delivery.city === ELSEWHERE ? 'Delivery elsewhere in Pakistan' : `Delivery to ${delivery.city}`}
                </strong>
                {delivery.feePaisa === 0 ? 'Free' : formatPKR(delivery.feePaisa)},{' '}
                {deliveryDays(delivery.etaMinDays, delivery.etaMaxDays)}.{' '}
                <button
                  ref={changeButton}
                  type="button"
                  onClick={() => setChanging(true)}
                  className="min-h-6 text-ink underline underline-offset-4"
                >
                  Change city
                </button>
              </p>
            ) : (
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
                <label htmlFor={id} className="font-bold text-ink">
                  Deliver to
                </label>
                <span className="relative max-w-full min-w-0 justify-self-start">
                  <select
                    id={id}
                    value={city}
                    onChange={(e) => choose(e.target.value)}
                    className="h-11 w-full max-w-full cursor-pointer appearance-none truncate rounded-full border-[1.5px] border-input bg-surface pr-10 pl-4 text-[15.5px] font-semibold text-ink"
                  >
                    <option value="">Choose your city</option>
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value={ELSEWHERE}>Another city</option>
                  </select>
                  <ChevronDownIcon
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 right-3.5 size-[17px] -translate-y-1/2"
                    strokeWidth={2.4}
                  />
                </span>
                <span className="col-span-2">
                  {city && quote === undefined
                    ? 'Working out the fee…'
                    : city && quote && !quote.delivery && quote.problems[0]
                      ? quote.problems[0]
                      : 'See the charge and how many days it takes'}
                </span>
              </div>
            ))}
        </div>
      </Line>
      <Line icon={PhoneIcon}>
        <strong className="block text-ink">A real person confirms your order</strong>
        By phone or WhatsApp, before it ships.
        {returns && (
          <>
            {' '}
            <Link href={returns.href} className="text-ink underline underline-offset-4">
              Returns: {returns.days} days
            </Link>
          </>
        )}
      </Line>
    </div>
  );
}

const Line = ({
  icon: Icon,
  children,
}: {
  icon: ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  children: ReactNode;
}) => (
  <div className="flex items-center gap-[15px] py-[13px]">
    <Icon aria-hidden className="size-[26px] shrink-0 text-brand" strokeWidth={1.7} />
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);
