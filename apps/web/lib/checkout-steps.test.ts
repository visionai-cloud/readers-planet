import { describe, expect, it } from 'vitest';
import { stepsDone } from './checkout-steps';

const FILLED = {
  phone: '0300 1234567',
  customerName: 'Ayesha Khan',
  email: '',
  city: 'Lahore',
  area: 'Gulberg III',
  line1: 'House 12, Street 4',
};
const OPEN = { delivers: true, payable: true };

describe('stepsDone', () => {
  it('ticks every step once all that is required is there', () => {
    expect(stepsDone(FILLED, OPEN)).toEqual({ details: true, address: true, payment: true });
  });
  it('ticks nothing on an empty form', () => {
    const empty = { phone: '', customerName: '', email: '', city: '', area: '', line1: '' };
    expect(stepsDone(empty, OPEN)).toEqual({ details: false, address: false, payment: false });
  });
  it('waits for a real mobile number, and for an email that was started to be right', () => {
    expect(stepsDone({ ...FILLED, phone: '0300 12' }, OPEN).details).toBe(false);
    expect(stepsDone({ ...FILLED, email: 'ayesha@' }, OPEN).details).toBe(false);
    expect(stepsDone({ ...FILLED, email: 'ayesha@example.com' }, OPEN).details).toBe(true);
  });
  it('doesn’t take spaces for an answer', () => {
    expect(stepsDone({ ...FILLED, line1: '  ' }, OPEN).address).toBe(false);
  });
  it('leaves the address open in a city the shop doesn’t deliver to, and payment with it', () => {
    expect(stepsDone(FILLED, { ...OPEN, delivers: false })).toEqual({ details: true, address: false, payment: false });
  });
  it('leaves payment open until there is a way to pay', () => {
    expect(stepsDone(FILLED, { ...OPEN, payable: false })).toEqual({ details: true, address: true, payment: false });
  });
});
