import type { AdminZone } from '@rp/shared/admin-orders';
import type { Metadata } from 'next';
import { ZoneEditor } from '@/components/admin/orders/zone-editor';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Delivery zones' };

/** Delivery fees by city: what checkout charges, and how long delivery takes. */
export default async function DeliveryZonesPage() {
  const { zones } = await adminGet<{ zones: AdminZone[] }>('v1/admin/shipping-zones');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Delivery zones</h1>
        <p className="text-ink-2">
          Checkout charges by the zone of the customer’s city: the first kilo, then each kilo started after it. A book
          with no weight recorded counts as 500 g. Changes apply to the next checkout at once.
        </p>
      </div>
      {zones.length === 0 && (
        <p className="rounded-xl border border-line bg-surface p-5 font-semibold">
          No zones yet: checkout can’t deliver anywhere until you add one.
        </p>
      )}
      {zones.map((z) => (
        <ZoneEditor key={z.id} zone={z} />
      ))}
      <ZoneEditor />
    </div>
  );
}
