import { describe, expect, it } from 'vitest';
import { codeForOrder, forgetCode } from './discount-code';

const applied = { code: 'SAVE10', kind: 'PERCENT' as const, offer: '10% off', discountPaisa: 25_000, problem: null };

describe('the discount code in the cart', () => {
  it('goes with the order only when it applies (one that doesn’t would refuse the order)', () => {
    expect(codeForOrder({ code: applied })).toBe('SAVE10');
    expect(codeForOrder({ code: { ...applied, discountPaisa: 0, problem: 'That code has ended.' } })).toBeNull();
    expect(codeForOrder({ code: null })).toBeNull();
    expect(codeForOrder(undefined)).toBeNull();
  });

  it('is forgotten when the shop doesn’t have it, so it isn’t sent again with every price check', () => {
    expect(forgetCode({ ...applied, offer: '', discountPaisa: 0, problem: 'That code isn’t valid.' })).toBe(true);
    // A real code that doesn't apply yet (add more books, choose a city) is kept.
    expect(forgetCode({ ...applied, discountPaisa: 0, problem: 'That code is for orders of Rs 3,000 or more.' })).toBe(
      false,
    );
    expect(forgetCode(applied)).toBe(false);
    expect(forgetCode(null)).toBe(false);
  });
});
