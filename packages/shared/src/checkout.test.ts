import { describe, expect, it } from 'vitest';
import {
  deliveryFee,
  firstName,
  mustPayFirst,
  prepayRequired,
  staffChoiceHolds,
  orderRequestSchema,
  quoteRequestSchema,
  trackRequestSchema,
  zoneFor,
  type Zone,
} from './checkout';

const zones: Zone[] = [
  {
    id: 'z1',
    name: 'Lahore',
    cities: ['Lahore'],
    firstKgPaisa: 15_000,
    extraKgPaisa: 5_000,
    freeOverPaisa: 300_000,
    codAllowed: true,
    etaMinDays: 1,
    etaMaxDays: 2,
  },
  {
    id: 'z2',
    name: 'Major cities',
    cities: ['Karachi', 'Islamabad'],
    firstKgPaisa: 25_000,
    extraKgPaisa: 10_000,
    freeOverPaisa: null,
    codAllowed: true,
    etaMinDays: 2,
    etaMaxDays: 4,
  },
  {
    id: 'z3',
    name: 'Rest of Pakistan',
    cities: [],
    firstKgPaisa: 30_000,
    extraKgPaisa: 12_000,
    freeOverPaisa: 300_000,
    codAllowed: false,
    etaMinDays: 3,
    etaMaxDays: 6,
  },
];

describe('mustPayFirst', () => {
  it('takes cash on delivery until two parcels to the number came back', () => {
    expect(mustPayFirst(0)).toBe(false);
    expect(mustPayFirst(1)).toBe(false);
    expect(mustPayFirst(2)).toBe(true);
    expect(mustPayFirst(5)).toBe(true);
  });
});

describe('prepayRequired (staff’s choice over the 2-refusal rule)', () => {
  it('follows the rule when staff haven’t chosen', () => {
    expect(prepayRequired(1, null)).toBe(false);
    expect(prepayRequired(2, null)).toBe(true);
  });

  it('keeps a number on prepay that staff put there, whatever its refusals', () => {
    const on = { prepayOnly: true, refusedWhenSet: 0 };
    expect(prepayRequired(0, on)).toBe(true);
    expect(staffChoiceHolds(0, on)).toBe(true);
    expect(staffChoiceHolds(5, on)).toBe(true);
  });

  it('lets a lifted number pay on delivery until another parcel comes back', () => {
    const lifted = { prepayOnly: false, refusedWhenSet: 2 };
    expect(prepayRequired(2, lifted)).toBe(false);
    expect(staffChoiceHolds(2, lifted)).toBe(true);
    // A third refusal: the lift covered the first two only.
    expect(prepayRequired(3, lifted)).toBe(true);
    expect(staffChoiceHolds(3, lifted)).toBe(false);
  });
});

describe('zoneFor', () => {
  it('finds a city’s zone whatever its case or spacing, and sends any other city to the catch-all zone', () => {
    expect(zoneFor(zones, ' lahore ')?.id).toBe('z1');
    expect(zoneFor(zones, 'KARACHI')?.id).toBe('z2');
    expect(zoneFor(zones, 'Sukkur')?.id).toBe('z3');
  });

  it('has no zone for a city when there is no catch-all, or no city yet', () => {
    expect(zoneFor(zones.slice(0, 2), 'Sukkur')).toBeNull();
    expect(zoneFor(zones, '')).toBeNull();
  });
});

describe('deliveryFee', () => {
  it('charges the first kilo, then each started kilo after it', () => {
    expect(deliveryFee(zones[1]!, 400, 100_000)).toBe(25_000);
    expect(deliveryFee(zones[1]!, 1_000, 100_000)).toBe(25_000);
    expect(deliveryFee(zones[1]!, 1_001, 100_000)).toBe(35_000);
    expect(deliveryFee(zones[1]!, 3_500, 100_000)).toBe(55_000);
  });

  it('is free from the zone’s threshold up, and never free in a zone without one', () => {
    expect(deliveryFee(zones[0]!, 2_000, 299_999)).toBe(20_000);
    expect(deliveryFee(zones[0]!, 2_000, 300_000)).toBe(0);
    expect(deliveryFee(zones[1]!, 2_000, 10_000_000)).toBe(35_000);
  });
});

describe('the order request', () => {
  const valid = {
    checkoutId: '0190f1e6-7b5c-7cc0-8000-000000000001',
    items: [{ editionId: '0190f1e6-7b5c-7cc0-8000-0000000000aa', quantity: 2 }],
    customerName: '  Hamza Ali ',
    phone: '0300-1234567',
    email: '',
    city: ' Lahore ',
    area: 'Gulberg III',
    line1: 'House 12, Street 4',
    landmark: '',
    note: '',
    paymentMethod: 'COD',
  };

  it('stores the phone in one form, and trims everything else', () => {
    expect(orderRequestSchema.parse(valid)).toEqual({
      ...valid,
      customerName: 'Hamza Ali',
      phone: '+923001234567',
      email: null,
      city: 'Lahore',
      landmark: null,
      note: null,
      code: null,
      giftWrap: false,
    });
  });

  it('asks for gift wrap only when ticked (the API says if the shop offers it)', () => {
    expect(orderRequestSchema.parse({ ...valid, giftWrap: true }).giftWrap).toBe(true);
    expect(quoteRequestSchema.parse({ items: valid.items }).giftWrap).toBe(false);
    expect(quoteRequestSchema.parse({ items: valid.items, giftWrap: true }).giftWrap).toBe(true);
    expect(quoteRequestSchema.safeParse({ items: valid.items, giftWrap: 'yes' }).success).toBe(false);
  });

  it('takes a discount code however it is typed (the API says if it applies)', () => {
    expect(orderRequestSchema.parse({ ...valid, code: ' eid 2026 ' }).code).toBe('EID2026');
    expect(quoteRequestSchema.parse({ items: valid.items, code: 'exam-20' }).code).toBe('EXAM-20');
    expect(quoteRequestSchema.parse({ items: valid.items, code: '' }).code).toBeNull();
  });

  it('says what is wrong with a phone, an email, or a missing address', () => {
    const result = orderRequestSchema.safeParse({ ...valid, phone: '042 1234567', email: 'not an email', line1: ' ' });
    expect(result.success).toBe(false);
    const fields = Object.fromEntries((result.error?.issues ?? []).map((i) => [i.path[0], i.message]));
    expect(fields).toEqual({
      phone: 'Enter a mobile number, like 0300 1234567',
      email: 'Enter an email address, like name@example.com, or leave it empty',
      line1: 'Enter the house, street and block',
    });
  });

  it('takes cash on delivery only, for now', () => {
    expect(orderRequestSchema.safeParse({ ...valid, paymentMethod: 'JAZZCASH' }).success).toBe(false);
  });

  it('keeps carts to a sensible size: up to 30 different books, 10 of each', () => {
    const item = (n: number, quantity = 1) => ({
      editionId: `0190f1e6-7b5c-7cc0-8000-${String(n).padStart(12, '0')}`,
      quantity,
    });
    expect(quoteRequestSchema.safeParse({ items: Array.from({ length: 30 }, (_, i) => item(i)) }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ items: Array.from({ length: 31 }, (_, i) => item(i)) }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ items: [item(1, 11)] }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ items: [item(1), item(1)] }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ items: [] }).success).toBe(false);
  });
});

describe('the track request', () => {
  it('reads an order number as customers type it', () => {
    const number = (n: string) => trackRequestSchema.parse({ number: n, phone: '0300 1234567' }).number;
    expect(number('RP-10532')).toBe(10532);
    expect(number(' rp10532 ')).toBe(10532);
    expect(number('RP–10532')).toBe(10532); // an en dash, from phone keyboards' autocorrect
    expect(number('#10532')).toBe(10532);
    expect(number('10532')).toBe(10532);
  });

  it('refuses a number longer than any order number, as a field error', () => {
    const result = trackRequestSchema.safeParse({ number: '923001234567', phone: '0300 1234567' });
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['number', 'Enter the order number, like RP-10532'],
    ]);
  });

  it('gives a first name the same way everywhere', () => {
    expect(firstName('  Hamza   Ali ')).toBe('Hamza');
    expect(firstName('Madonna')).toBe('Madonna');
  });

  it('says what is wrong with each field', () => {
    const result = trackRequestSchema.safeParse({ number: 'RP-', phone: 'xyz' });
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['number', 'Enter the order number, like RP-10532'],
      ['phone', 'Enter the mobile number you ordered with'],
    ]);
  });
});
