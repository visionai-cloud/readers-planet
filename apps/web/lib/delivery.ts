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
