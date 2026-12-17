'use client';

import { formatPKR } from '@rp/shared';
import type { CheckoutQuote } from '@rp/shared/checkout';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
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
      ? ` · free delivery over ${formatPKR(delivery.freeOverPaisa)}`
      : ''
    : anywhere
      ? ` · free delivery over ${formatPKR(anywhere.overPaisa)}${anywhere.everywhere ? '' : ' in some cities'}`
      : '';

  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] bg-soft px-3.5 py-3 text-sm lg:gap-2 lg:border lg:border-line lg:bg-surface lg:p-4 lg:text-[15px]">
      <p>
        <strong>{cod ? 'Cash on delivery' : 'Pay by bank transfer'}</strong>
        {cod ? ' available' : ` in ${delivery!.city}`}
        {freeNote}
      </p>
      {/* Reserves the city row's height on phones before the cities load, so nothing below moves. */}
      <div aria-live="polite" className="min-h-6">
        {cities.length > 0 &&
          (delivery && !changing ? (
            <p>
              {delivery.city === ELSEWHERE ? 'Delivery elsewhere in Pakistan' : `Delivery to ${delivery.city}`}:{' '}
              {delivery.feePaisa === 0 ? 'free' : formatPKR(delivery.feePaisa)},{' '}
              {deliveryDays(delivery.etaMinDays, delivery.etaMaxDays)} ·{' '}
              <button
                ref={changeButton}
                type="button"
                onClick={() => setChanging(true)}
                className="min-h-6 underline underline-offset-2"
              >
                change city
              </button>
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <label htmlFor={id} className="font-semibold">
                Deliver to
              </label>
              <select
                id={id}
                value={city}
                onChange={(e) => choose(e.target.value)}
                className="h-11 min-w-0 rounded-lg border-[1.5px] border-input bg-surface px-3 text-[15px]"
              >
                <option value="">Choose your city</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value={ELSEWHERE}>Another city</option>
              </select>
              {city && quote === undefined && <span className="text-ink-3">Working out the fee…</span>}
              {city && quote && !quote.delivery && quote.problems[0] && (
                <span className="text-ink-2">{quote.problems[0]}</span>
              )}
            </div>
          ))}
      </div>
      <p className="text-ink-2">
        We confirm every order by phone or WhatsApp before it ships.
        {returns && (
          <>
            {' '}
            <Link href={returns.href} className="underline underline-offset-2">
              Returns: {returns.days} days
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
