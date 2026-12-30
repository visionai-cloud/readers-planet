import type { Metadata } from 'next';
import { formatPKR } from '@rp/shared';
import Link from 'next/link';
import { Guide } from '@/components/store/guide/guide';
import { ZoneParcels } from '@/components/store/guide/zone-parcels';
import { getDeliveryZones, getStoreContent } from '@/lib/api';
import { zonePlaces } from '@/lib/delivery';

export const metadata: Metadata = {
  title: 'Delivery',
  description: 'What delivery costs and how long it takes across Pakistan, and where you can pay cash on delivery.',
};

const SECTION = 'font-serif text-[25px] leading-tight font-[650] tracking-[-0.018em] lg:text-[28px]';

/** Delivery rates and times by zone, as staff set them (admin: Delivery zones); checkout charges the same. */
export default async function DeliveryPage() {
  const [zones, content] = await Promise.all([getDeliveryZones(), getStoreContent()]);
  return (
    <Guide
      title="Delivery"
      path="/delivery"
      intro={
        <p className="mt-3 max-w-[620px] text-lg text-ink-3">
          The fee depends on your city and your parcel’s weight. Checkout shows the exact fee before you order.
        </p>
      }
      content={content}
    >
      {zones.length === 0 ? (
        <p className="rounded-3xl bg-soft p-6">
          Delivery rates aren’t listed yet. Add your books to the cart and checkout will show the fee for your city.
        </p>
      ) : (
        <>
          <ZoneParcels zones={zones} />
          {/* Desktop. On phones each parcel's label says its rates. */}
          <section aria-labelledby="costs" className="mt-11 hidden lg:block">
            <h2 id="costs" className={SECTION}>
              What it costs
            </h2>
            <table className="mt-3 w-full text-left">
              <caption className="sr-only">Delivery rates</caption>
              <thead className="border-b-2 border-line-strong/60 text-[15px] text-ink-3">
                <tr>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Where
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                    First kg
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                    Each extra kg
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                    Free delivery from
                  </th>
                  <th scope="col" className="py-2.5 pl-4 font-semibold">
                    Cash on delivery
                  </th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone.name} className="border-b border-line align-top last:border-b-0">
                    <th scope="row" className="py-3.5 pr-4 font-semibold">
                      {zonePlaces(zone, zones.length)}
                    </th>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                      {formatPKR(zone.firstKgPaisa)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                      {formatPKR(zone.extraKgPaisa)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                      {zone.freeOverPaisa == null ? '—' : formatPKR(zone.freeOverPaisa)}
                    </td>
                    <td className="py-3.5 pl-4">{zone.codAllowed ? 'Yes' : 'No, bank transfer first'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      <section aria-labelledby="after" className="mt-10 max-w-[680px]">
        <h2 id="after" className={SECTION}>
          After you order
        </h2>
        <p className="mt-2 text-[17px] leading-[1.7] text-ink-2">
          Books we order in take longer: each book’s page says when it’s expected. You can follow your parcel on the{' '}
          <Link href="/track" className="font-semibold underline underline-offset-4">
            track your order
          </Link>{' '}
          page.
        </p>
      </section>
    </Guide>
  );
}
