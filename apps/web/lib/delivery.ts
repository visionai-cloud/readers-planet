import { formatPKR } from '@rp/shared';
import type { DeliveryZones } from '@rp/shared/checkout';

// The delivery page's words for the rates staff set (admin: Delivery zones). Checkout prices a parcel the same way
// (deliveryFee in @rp/shared/checkout).

type Zone = DeliveryZones['zones'][number];

/** `Rs 150 for the first kg, Rs 50 for each kg after that. Free on orders of Rs 3,000 or more`. */
export function zoneRate(zone: Pick<Zone, 'firstKgPaisa' | 'extraKgPaisa' | 'freeOverPaisa'>): string {
  const rate =
    zone.extraKgPaisa === 0
      ? `${formatPKR(zone.firstKgPaisa)}, whatever the weight`
      : `${formatPKR(zone.firstKgPaisa)} for the first kg, ${formatPKR(zone.extraKgPaisa)} for each kg after that`;
  return zone.freeOverPaisa == null ? rate : `${rate}. Free on orders of ${formatPKR(zone.freeOverPaisa)} or more`;
}

/** The cities a zone covers. A zone without a list covers every city no other zone lists. */
export const zonePlaces = (zone: Pick<Zone, 'cities'>, zoneCount: number) =>
  zone.cities.length > 0 ? zone.cities.join(', ') : zoneCount > 1 ? 'Everywhere else in Pakistan' : 'All of Pakistan';

/** `1–2 days`, `1 day`. */
export const deliveryDays = (min: number, max: number) =>
  min === max ? `${min} day${min === 1 ? '' : 's'}` : `${min}–${max} days`;

/**
 * What the store may promise about free delivery before it knows the city: over the highest threshold when every zone
 * has one (true wherever the shopper is), else the lowest "in some cities"; null when no zone has free delivery.
 */
export function freeDelivery(
  zones: { freeOverPaisa: number | null }[],
): { overPaisa: number; everywhere: boolean } | null {
  const thresholds = zones.map((z) => z.freeOverPaisa).filter((t): t is number => t != null);
  if (thresholds.length === 0) return null;
  const everywhere = thresholds.length === zones.length;
  return { overPaisa: everywhere ? Math.max(...thresholds) : Math.min(...thresholds), everywhere };
}

/** The cities zones name, once each (as first written), A to Z: the address form's choices. */
export function namedCities(zones: Pick<Zone, 'cities'>[]): string[] {
  const byKey = new Map<string, string>();
  for (const city of zones.flatMap((z) => z.cities)) {
    const name = city.trim();
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}
