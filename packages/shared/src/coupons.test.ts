import { describe, expect, it } from 'vitest';
import {
  couponCodeSchema,
  couponDiscount,
  couponInputSchema,
  couponOffer,
  couponProblem,
  couponStatus,
  type CouponRules,
} from './coupons';

const now = new Date('2026-12-23T10:00:00.000Z');
const rules = (over: Partial<CouponRules> = {}): CouponRules => ({
  kind: 'PERCENT',
  percentOff: 10,
  amountOffPaisa: null,
  minOrderPaisa: 0,
  startsAt: null,
  endsAt: null,
  usageLimit: null,
  perCustomerLimit: null,
  isActive: true,
  categoryName: null,
  ...over,
});

describe('couponCodeSchema (what shoppers and staff type)', () => {
  it('takes any case and spacing, and keeps letters, digits and hyphens', () => {
    expect(couponCodeSchema.parse(' eid 2026 ')).toBe('EID2026');
    expect(couponCodeSchema.parse('exam-20')).toBe('EXAM-20');
    for (const bad of ['AB', '-EID', 'EID_20', 'X'.repeat(31)])
      expect(couponCodeSchema.safeParse(bad).success).toBe(false);
  });
});

describe('couponDiscount', () => {
  it('takes a percentage off the books it covers, in whole rupees', () => {
    // 10% of Rs 1,095 is Rs 109.50: Rs 110 off.
    expect(couponDiscount(rules(), { eligiblePaisa: 109_500, deliveryPaisa: 15_000 })).toBe(11_000);
    expect(couponDiscount(rules({ percentOff: 100 }), { eligiblePaisa: 109_550, deliveryPaisa: null })).toBe(109_550);
  });

  it('takes a fixed amount off, never more than the books it covers', () => {
    const fixed = rules({ kind: 'FIXED', percentOff: null, amountOffPaisa: 50_000 });
    expect(couponDiscount(fixed, { eligiblePaisa: 200_000, deliveryPaisa: null })).toBe(50_000);
    expect(couponDiscount(fixed, { eligiblePaisa: 30_000, deliveryPaisa: null })).toBe(30_000);
  });

  it('takes the delivery fee off, once the city is known', () => {
    const free = rules({ kind: 'FREE_DELIVERY', percentOff: null });
    expect(couponDiscount(free, { eligiblePaisa: 200_000, deliveryPaisa: 25_000 })).toBe(25_000);
    expect(couponDiscount(free, { eligiblePaisa: 200_000, deliveryPaisa: null })).toBe(0);
  });
});

describe('couponStatus', () => {
  it('says whether a code works now, and if not why', () => {
    expect(couponStatus(rules(), 0, now)).toBe('active');
    expect(couponStatus(rules({ isActive: false }), 0, now)).toBe('disabled');
    expect(couponStatus(rules({ startsAt: new Date('2026-12-25T00:00:00+05:00') }), 0, now)).toBe('scheduled');
    expect(couponStatus(rules({ endsAt: new Date('2026-12-23T00:00:00+05:00') }), 0, now)).toBe('ended');
    expect(couponStatus(rules({ usageLimit: 100 }), 100, now)).toBe('used-up');
    expect(couponStatus(rules({ usageLimit: 100 }), 99, now)).toBe('active');
    // Switched off wins over everything else.
    expect(couponStatus(rules({ isActive: false, usageLimit: 1 }), 5, now)).toBe('disabled');
  });
});

describe('couponProblem (why a code doesn’t apply, in the shopper’s words)', () => {
  const order = {
    used: 0,
    usedByCustomer: null,
    subtotalPaisa: 300_000,
    eligiblePaisa: 300_000,
    deliveryPaisa: 15_000,
  };

  it('says nothing when the code applies', () => {
    expect(couponProblem(rules(), order, now)).toBeNull();
  });

  it('says why a code doesn’t work now', () => {
    expect(couponProblem(rules({ isActive: false }), order, now)).toBe(
      'That code isn’t valid. Check it and try again.',
    );
    expect(couponProblem(rules({ startsAt: new Date('2026-12-25T00:00:00+05:00') }), order, now)).toBe(
      'That code starts on 25 Dec 2026.',
    );
    expect(couponProblem(rules({ endsAt: new Date('2026-12-20T00:00:00+05:00') }), order, now)).toBe(
      'That code has ended.',
    );
    expect(couponProblem(rules({ usageLimit: 3 }), { ...order, used: 3 }, now)).toBe(
      'That code has been used as many times as it can be.',
    );
  });

  it('counts a customer’s own uses once their number is known', () => {
    const once = rules({ perCustomerLimit: 1 });
    expect(couponProblem(once, { ...order, usedByCustomer: null }, now)).toBeNull();
    expect(couponProblem(once, { ...order, usedByCustomer: 1 }, now)).toBe(
      'This phone number has already used that code as many times as it can.',
    );
  });

  it('says how much more to add for a minimum order, and which books a category code is for', () => {
    expect(couponProblem(rules({ minOrderPaisa: 345_500 }), order, now)).toBe(
      'That code is for orders of Rs 3,455 or more: add Rs 455 more.',
    );
    expect(couponProblem(rules({ categoryName: 'Exam and academic' }), { ...order, eligiblePaisa: 0 }, now)).toBe(
      'That code is for Exam and academic books, and none are in your cart.',
    );
  });

  it('says when delivery is already free', () => {
    const free = rules({ kind: 'FREE_DELIVERY', percentOff: null });
    expect(couponProblem(free, { ...order, deliveryPaisa: 0 }, now)).toBe('Delivery is already free on this order.');
    // Not known yet: it will apply once the city is chosen.
    expect(couponProblem(free, { ...order, deliveryPaisa: null }, now)).toBeNull();
  });
});

describe('couponOffer', () => {
  it('words what a code gives', () => {
    expect(couponOffer(rules())).toBe('10% off');
    expect(couponOffer(rules({ kind: 'FIXED', percentOff: null, amountOffPaisa: 50_000 }))).toBe('Rs 500 off');
    expect(couponOffer(rules({ kind: 'FREE_DELIVERY', percentOff: null }))).toBe('Free delivery');
    expect(couponOffer(rules({ percentOff: 15, categoryName: 'Urdu' }))).toBe('15% off Urdu books');
    expect(couponOffer(rules({ kind: 'FREE_DELIVERY', percentOff: null, categoryName: 'Urdu' }))).toBe(
      'Free delivery with Urdu books',
    );
  });
});

describe('couponInputSchema (the admin’s form)', () => {
  const input = {
    code: 'exam20',
    kind: 'PERCENT',
    percentOff: 20,
    amountOffPaisa: null,
    minOrderPaisa: 200_000,
    categoryId: null,
    startsOn: null,
    endsOn: '2027-01-31',
    usageLimit: null,
    perCustomerLimit: 1,
    isActive: true,
  };

  it('takes a code with the value its kind needs', () => {
    expect(couponInputSchema.parse(input)).toMatchObject({ code: 'EXAM20', percentOff: 20, endsOn: '2027-01-31' });
    expect(
      couponInputSchema.safeParse({ ...input, kind: 'FIXED', percentOff: null, amountOffPaisa: 50_000 }).success,
    ).toBe(true);
    expect(couponInputSchema.safeParse({ ...input, kind: 'FREE_DELIVERY', percentOff: null }).success).toBe(true);
  });

  it('says what is missing or wrong, on the field', () => {
    const issues = (over: object) =>
      (couponInputSchema.safeParse({ ...input, ...over }).error?.issues ?? []).map((i) => [
        i.path.join('.'),
        i.message,
      ]);
    expect(issues({ percentOff: null })).toEqual([['percentOff', 'Enter the percentage off, 1 to 100']]);
    expect(issues({ kind: 'FIXED', percentOff: null })).toEqual([['amountOffPaisa', 'Enter the amount off']]);
    expect(issues({ startsOn: '2027-02-01' })).toEqual([['endsOn', 'End on or after the start']]);
    expect(issues({ endsOn: '2027-02-30' })[0]?.[0]).toBe('endsOn');
    // Not a day at all: said on the field, never an error.
    expect(issues({ endsOn: '2027-13-01' })).toEqual([['endsOn', 'Choose a real day']]);
    expect(issues({ startsOn: '2027-00-10' })).toEqual([['startsOn', 'Choose a real day']]);
  });
});
