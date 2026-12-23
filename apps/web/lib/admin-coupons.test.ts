import type { AdminCoupon } from '@rp/shared/coupons';
import { describe, expect, it } from 'vitest';
import { couponFromForm, couponStatusBadge, couponToForm, couponWhen } from './admin-coupons';

const coupon: AdminCoupon = {
  id: 'c1',
  code: 'EXAM20',
  kind: 'PERCENT',
  percentOff: 20,
  amountOffPaisa: null,
  minOrderPaisa: 200_000,
  category: { id: '0190f1e6-7b5c-7cc0-8000-0000000000e0', name: 'Exam and academic' },
  startsOn: null,
  endsOn: '2027-01-31',
  usageLimit: null,
  perCustomerLimit: 1,
  isActive: true,
  used: 12,
  hasOrders: true,
  status: 'active',
  offer: '20% off Exam and academic books',
};

describe('the discount code form', () => {
  it('starts empty for a new code (percentage off, the whole store, on), or from the code', () => {
    expect(couponToForm()).toEqual({
      code: '',
      kind: 'PERCENT',
      percent: '',
      amount: '',
      minOrder: '',
      categoryId: '',
      startsOn: '',
      endsOn: '',
      usageLimit: '',
      perCustomerLimit: '',
      isActive: true,
    });
    expect(couponToForm(coupon)).toEqual({
      code: 'EXAM20',
      kind: 'PERCENT',
      percent: '20',
      amount: '',
      minOrder: '2000',
      categoryId: '0190f1e6-7b5c-7cc0-8000-0000000000e0',
      startsOn: '',
      endsOn: '2027-01-31',
      usageLimit: '',
      perCustomerLimit: '1',
      isActive: true,
    });
  });

  it('becomes what the API takes: rupees in paisa, blanks as none', () => {
    const result = couponFromForm({ ...couponToForm(coupon), minOrder: 'Rs 2,000', kind: 'FIXED', amount: '500' });
    expect(result).toEqual({
      ok: true,
      input: {
        code: 'EXAM20',
        kind: 'FIXED',
        percentOff: null,
        amountOffPaisa: 50_000,
        minOrderPaisa: 200_000,
        categoryId: '0190f1e6-7b5c-7cc0-8000-0000000000e0',
        startsOn: null,
        endsOn: '2027-01-31',
        usageLimit: null,
        perCustomerLimit: 1,
        isActive: true,
      },
    });
    expect(couponFromForm({ ...couponToForm(), code: 'eid 2026', kind: 'FREE_DELIVERY' })).toMatchObject({
      ok: true,
      input: { code: 'EID2026', minOrderPaisa: 0, categoryId: null, usageLimit: null },
    });
  });

  it('reads only the value its type uses, whatever is left in the other (now hidden) field', () => {
    expect(
      couponFromForm({ ...couponToForm(), code: 'RS500', kind: 'FIXED', percent: '150', amount: '500' }),
    ).toMatchObject({
      ok: true,
      input: { kind: 'FIXED', percentOff: null, amountOffPaisa: 50_000 },
    });
    expect(couponFromForm({ ...couponToForm(), code: 'TEN', percent: '10', amount: 'abc' })).toMatchObject({
      ok: true,
      input: { kind: 'PERCENT', percentOff: 10, amountOffPaisa: null },
    });
  });

  it('puts each problem on its field', () => {
    expect(couponFromForm({ ...couponToForm(), code: 'x', percent: '120', minOrder: 'lots', usageLimit: '0' })).toEqual(
      {
        ok: false,
        errors: {
          code: 'Use 3 to 30 letters, digits or hyphens',
          percent: 'Enter the percentage off, 1 to 100',
          minOrder: 'Enter an amount in rupees, like 2,000',
          usageLimit: 'Enter a whole number, 1 or more, or leave it empty',
        },
      },
    );
    expect(couponFromForm({ ...couponToForm(), code: 'RS500', kind: 'FIXED' })).toEqual({
      ok: false,
      errors: { amount: 'Enter the amount off' },
    });
  });
});

describe('a code in the list', () => {
  it('says its state in words, with a colour', () => {
    expect(couponStatusBadge('active')).toEqual({ label: 'Active', tone: 'ok' });
    expect(couponStatusBadge('scheduled')).toEqual({ label: 'Scheduled', tone: 'info' });
    expect(couponStatusBadge('ended')).toEqual({ label: 'Ended', tone: 'neutral' });
    expect(couponStatusBadge('used-up')).toEqual({ label: 'Used up', tone: 'neutral' });
    expect(couponStatusBadge('disabled')).toEqual({ label: 'Switched off', tone: 'bad' });
  });

  it('says when it works', () => {
    expect(couponWhen(coupon)).toBe('Until 31 Jan 2027');
    expect(couponWhen({ ...coupon, endsOn: null })).toBe('No end');
    expect(couponWhen({ ...coupon, startsOn: '2027-01-01', status: 'scheduled' })).toBe(
      'From 1 Jan 2027 to 31 Jan 2027',
    );
    expect(couponWhen({ ...coupon, startsOn: '2027-01-01', endsOn: null, status: 'scheduled' })).toBe(
      'From 1 Jan 2027',
    );
  });
});
