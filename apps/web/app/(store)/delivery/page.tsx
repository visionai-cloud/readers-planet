import type { Metadata } from 'next';
import { formatPKR } from '@rp/shared';
import Link from 'next/link';
import { getDeliveryZones } from '@/lib/api';
import { deliveryDays, zonePlaces, zoneRate } from '@/lib/delivery';

export const metadata: Metadata = {
  title: 'Delivery',
  description: 'What delivery costs and how long it takes across Pakistan, and where you can pay cash on delivery.',
};

/** Delivery rates and times by zone, as staff set them (admin: Delivery zones); checkout charges the same. */
export default async function DeliveryPage() {
  const zones = await getDeliveryZones();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10 lg:max-w-5xl lg:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Delivery</h1>
        <p className="text-lg text-ink-2">
          The fee depends on your city and your parcel’s weight. Checkout shows the exact fee before you order.
        </p>
      </div>

      {zones.length === 0 ? (
        <p className="rounded-xl bg-surface p-5">
          Delivery rates aren’t listed yet. Add your books to the cart and checkout will show the fee for your city.
        </p>
      ) : (
        <>
          {/* Desktop (design: InfoDelivery.dc.html): how long each zone takes, then the rates as a table. A zone's name
            is for staff only: shoppers see its cities. */}
          <div className="hidden flex-col gap-6 lg:flex">
            <ul className="grid grid-cols-3 gap-3" aria-label="Delivery times">
              {zones.map((zone) => (
                <li key={zone.name} className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-4">
                  <span className="truncate text-sm text-ink-3">{zonePlaces(zone, zones.length)}</span>
                  <span className="text-lg font-bold">Usually {deliveryDays(zone.etaMinDays, zone.etaMaxDays)}</span>
                  <span className="text-[13px] text-ink-3">for books in stock</span>
                </li>
              ))}
            </ul>
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Delivery rates</caption>
                <thead className="border-b border-line bg-soft/60 text-xs text-ink-2">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-bold">
                      Where
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">
                      First kg
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">
                      Each extra kg
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">
                      Free delivery from
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-bold">
                      Cash on delivery
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {zones.map((zone) => (
                    <tr key={zone.name} className="border-b border-line align-top last:border-b-0">
                      <th scope="row" className="px-4 py-3 font-semibold">
                        {zonePlaces(zone, zones.length)}
                      </th>
                      <td className="px-4 py-3 text-right tabular-nums">{formatPKR(zone.firstKgPaisa)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatPKR(zone.extraKgPaisa)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {zone.freeOverPaisa == null ? '—' : formatPKR(zone.freeOverPaisa)}
                      </td>
                      <td className="px-4 py-3">{zone.codAllowed ? 'Yes' : 'No, bank transfer first'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <ul className="flex flex-col gap-4 lg:hidden" aria-label="Delivery rates">
            {zones.map((zone) => (
              <li key={zone.name} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
                <h2 className="font-serif text-xl font-bold">{zonePlaces(zone, zones.length)}</h2>
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
                  <dt className="text-ink-3">Delivery</dt>
                  <dd className="tabular-nums">{zoneRate(zone)}</dd>
                  <dt className="text-ink-3">Arrives</dt>
                  <dd>Usually {deliveryDays(zone.etaMinDays, zone.etaMaxDays)} for books in stock</dd>
                  <dt className="text-ink-3">Paying</dt>
                  <dd>{zone.codAllowed ? 'Cash on delivery, or bank transfer' : 'Bank transfer, before we send it'}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      <section aria-labelledby="after" className="flex flex-col gap-2">
        <h2 id="after" className="font-serif text-xl font-bold">
          After you order
        </h2>
        <p>
          Books we order in take longer: each book’s page says when it’s expected. You can follow your parcel on the{' '}
          <Link href="/track" className="font-semibold underline underline-offset-4">
            track your order
          </Link>{' '}
          page.
        </p>
      </section>
    </div>
  );
}
