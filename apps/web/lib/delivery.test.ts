import { describe, expect, it } from 'vitest';
import { deliveryDays, freeDelivery, zonePlaces, zoneRate, namedCities } from './delivery';

const zone = { firstKgPaisa: 15_000, extraKgPaisa: 5_000, freeOverPaisa: null as number | null };

describe('zoneRate', () => {
  it('says what a parcel costs, by weight, and when delivery is free', () => {
    expect(zoneRate(zone)).toBe('Rs 150 for the first kg, Rs 50 for each kg after that');
    expect(zoneRate({ ...zone, extraKgPaisa: 0 })).toBe('Rs 150, whatever the weight');
    expect(zoneRate({ ...zone, freeOverPaisa: 300_000 })).toBe(
      'Rs 150 for the first kg, Rs 50 for each kg after that. Free on orders of Rs 3,000 or more',
    );
  });
});

describe('zonePlaces', () => {
  it('names the cities, or the rest of the country for the zone without a list', () => {
    expect(zonePlaces({ cities: ['Lahore', 'Kasur'] }, 2)).toBe('Lahore, Kasur');
    expect(zonePlaces({ cities: [] }, 2)).toBe('Everywhere else in Pakistan');
    expect(zonePlaces({ cities: [] }, 1)).toBe('All of Pakistan');
  });
});

describe('deliveryDays', () => {
  it('reads as checkout says it', () => {
    expect(deliveryDays(1, 2)).toBe('1–2 days');
    expect(deliveryDays(1, 1)).toBe('1 day');
    expect(deliveryDays(3, 3)).toBe('3 days');
  });
});

describe('freeDelivery', () => {
  const zone = (freeOverPaisa: number | null) => ({ freeOverPaisa });

  it('promises free delivery everywhere only when every zone has it, at the highest threshold', () => {
    expect(freeDelivery([zone(300_000), zone(500_000)])).toEqual({ overPaisa: 500_000, everywhere: true });
  });

  it('says "in some cities" when a zone has none, and nothing when none do', () => {
    expect(freeDelivery([zone(300_000), zone(null)])).toEqual({ overPaisa: 300_000, everywhere: false });
    expect(freeDelivery([zone(null)])).toBeNull();
    expect(freeDelivery([])).toBeNull();
  });
});

describe('namedCities', () => {
  it('lists every city a zone names once, A to Z, whatever its capitals or spaces', () => {
    expect(
      namedCities([
        { cities: ['Lahore', 'Islamabad'] },
        { cities: [] },
        { cities: [' karachi', 'lahore ', 'Rawalpindi'] },
      ]),
    ).toEqual(['Islamabad', 'karachi', 'Lahore', 'Rawalpindi']);
  });
});
