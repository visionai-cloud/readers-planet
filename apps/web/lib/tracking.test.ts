import { describe, expect, it } from 'vitest';
import { journey, orderHeadline, payByLabel, progressSteps, stampOf, trackMoney } from './tracking';

const at = (h: number) => `2026-12-17T0${h}:00:00.000Z`;
const base = {
  placedAt: at(4),
  payBy: null,
  notPaidInTime: false,
  confirmedAt: null,
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
  returned: false,
  courier: null,
  trackingNo: null,
};

describe('progressSteps', () => {
  it('shows a new order waiting for our call, with what comes after', () => {
    expect(progressSteps({ status: 'PENDING_CONFIRMATION', paymentMethod: 'COD', progress: base })).toEqual([
      { label: 'Order placed', detail: '17 Dec, 9:00 am', state: 'done' },
      { label: 'Confirmed with you', detail: 'We’ll call or WhatsApp you to confirm before we ship', state: 'current' },
      { label: 'With the courier', detail: null, state: 'upcoming' },
      { label: 'Delivered', detail: 'You pay the rider when it arrives', state: 'upcoming' },
    ]);
  });

  it('shows a confirmed order as being packed, so a step is always marked as now', () => {
    const confirmed = { ...base, confirmedAt: at(5) };
    expect(progressSteps({ status: 'CONFIRMED', paymentMethod: 'COD', progress: confirmed })[2]).toEqual({
      label: 'With the courier',
      detail: 'We’re packing your books',
      state: 'current',
    });
  });

  it('says on which number we’ll call, where the page may show it', () => {
    const steps = progressSteps(
      { status: 'PENDING_CONFIRMATION', paymentMethod: 'COD', progress: base },
      { phone: '0300 •••• 567' },
    );
    expect(steps[1]!.detail).toBe('We’ll call or WhatsApp you on 0300 •••• 567 to confirm before we ship');
  });

  it('names the courier and the tracking number once it ships, and the day it arrived', () => {
    const shipped = { ...base, confirmedAt: at(5), shippedAt: at(6), courier: 'TCS', trackingNo: '7712345' };
    expect(progressSteps({ status: 'CONFIRMED', paymentMethod: 'COD', progress: shipped }).slice(1)).toEqual([
      { label: 'Confirmed with you', detail: '17 Dec, 10:00 am', state: 'done' },
      { label: 'With the courier', detail: 'TCS, tracking number 7712345 · 17 Dec, 11:00 am', state: 'current' },
      { label: 'Delivered', detail: 'You pay the rider when it arrives', state: 'upcoming' },
    ]);
    const delivered = { ...shipped, deliveredAt: at(8) };
    expect(progressSteps({ status: 'COMPLETED', paymentMethod: 'COD', progress: delivered }).at(-1)).toEqual({
      label: 'Delivered',
      detail: '17 Dec, 1:00 pm',
      state: 'done',
    });
  });

  it('shows a cancelled order as cancelled, after what had happened', () => {
    const cancelled = { ...base, confirmedAt: at(5), cancelledAt: at(6) };
    expect(progressSteps({ status: 'CANCELLED', paymentMethod: 'COD', progress: cancelled })).toEqual([
      { label: 'Order placed', detail: '17 Dec, 9:00 am', state: 'done' },
      { label: 'Confirmed with you', detail: '17 Dec, 10:00 am', state: 'done' },
      {
        label: 'Cancelled',
        detail: '17 Dec, 11:00 am · Message us on WhatsApp if you didn’t expect this',
        state: 'cancelled',
      },
    ]);
  });
});

describe('a parcel that came back', () => {
  const returned = {
    ...base,
    confirmedAt: at(5),
    shippedAt: at(6),
    courier: 'TCS',
    trackingNo: '7712345',
    cancelledAt: at(8),
    returned: true,
  };

  it('shows the journey to the courier, then that it came back to us', () => {
    expect(progressSteps({ status: 'CANCELLED', paymentMethod: 'COD', progress: returned })).toEqual([
      { label: 'Order placed', detail: '17 Dec, 9:00 am', state: 'done' },
      { label: 'Confirmed with you', detail: '17 Dec, 10:00 am', state: 'done' },
      { label: 'With the courier', detail: 'TCS, tracking number 7712345 · 17 Dec, 11:00 am', state: 'done' },
      {
        label: 'Returned to us',
        detail:
          '17 Dec, 1:00 pm · The courier brought the parcel back. Message us on WhatsApp if you didn’t expect this',
        state: 'cancelled',
      },
    ]);
    expect(orderHeadline({ status: 'CANCELLED', paymentMethod: 'COD', progress: returned })).toBe('Returned to us');
  });
});

describe('orderHeadline', () => {
  it('says where the order is in one line, agreeing with the steps below it', () => {
    const headline = (status: Parameters<typeof orderHeadline>[0]['status'], over: object = {}) =>
      orderHeadline({ status, paymentMethod: 'COD', progress: { ...base, ...over } });
    expect(headline('PENDING_CONFIRMATION')).toBe('Waiting for us to confirm it with you');
    expect(headline('CONFIRMED', { confirmedAt: at(5) })).toBe('Confirmed: we’re packing your books');
    expect(headline('CONFIRMED', { confirmedAt: at(5), shippedAt: at(6), courier: 'TCS' })).toBe('With the courier');
    expect(headline('COMPLETED', { deliveredAt: at(7) })).toBe('Delivered');
    expect(headline('CANCELLED', { cancelledAt: at(7) })).toBe('Cancelled');
  });
});

describe('a bank-transfer order', () => {
  const bank = (paymentStatus: 'UNPAID' | 'AWAITING_VERIFICATION' | 'PAID', over: object = {}) => ({
    status: (paymentStatus === 'PAID' ? 'CONFIRMED' : 'PENDING_CONFIRMATION') as 'CONFIRMED' | 'PENDING_CONFIRMATION',
    paymentMethod: 'BANK_TRANSFER' as const,
    paymentStatus,
    progress: { ...base, ...over },
  });

  it('waits for the transfer, then the check, then confirms with the payment', () => {
    // The order page takes the receipt; tracking by number and phone can't.
    expect(progressSteps(bank('UNPAID'), { takesReceipt: true })[1]).toEqual({
      label: 'Payment received',
      detail: 'Send your bank transfer receipt from this page',
      state: 'current',
    });
    expect(progressSteps(bank('UNPAID'))[1]!.detail).toBe(
      'Send your bank transfer receipt from the order link you got at checkout',
    );
    expect(progressSteps(bank('AWAITING_VERIFICATION'))[1]).toEqual({
      label: 'Payment received',
      detail: 'We’re checking your receipt',
      state: 'current',
    });
    expect(progressSteps(bank('PAID', { confirmedAt: at(5) }))[1]).toEqual({
      label: 'Payment received',
      detail: '17 Dec, 10:00 am',
      state: 'done',
    });
    expect(progressSteps(bank('PAID', { confirmedAt: at(5) })).at(-1)!.detail).toBeNull();
  });

  it('says so in the headline', () => {
    expect(orderHeadline(bank('UNPAID'))).toBe('Waiting for your bank transfer');
    expect(orderHeadline(bank('AWAITING_VERIFICATION'))).toBe('We’re checking your receipt');
    expect(orderHeadline(bank('PAID', { confirmedAt: at(5) }))).toBe('Paid: we’re packing your books');
  });

  it('says by when to pay, in Pakistan time', () => {
    const due = bank('UNPAID', { payBy: '2026-12-19T04:00:00.000Z' });
    expect(payByLabel('2026-12-19T04:00:00.000Z')).toBe('Sat 19 Dec, 9:00 am');
    expect(progressSteps(due, { takesReceipt: true })[1]!.detail).toBe(
      'Send your bank transfer receipt from this page by Sat 19 Dec, 9:00 am',
    );
    expect(progressSteps(due)[1]!.detail).toBe(
      'Send your bank transfer receipt from the order link you got at checkout by Sat 19 Dec, 9:00 am',
    );
  });

  it('says why it was cancelled when the transfer didn’t arrive in time', () => {
    const expired = {
      ...bank('UNPAID', { cancelledAt: at(6), notPaidInTime: true }),
      status: 'CANCELLED' as const,
    };
    expect(orderHeadline(expired)).toBe('Cancelled: payment not received in time');
    expect(progressSteps(expired).at(-1)).toEqual({
      label: 'Cancelled',
      detail: '17 Dec, 11:00 am · We didn’t receive your bank transfer in time, so the books went back on sale',
      state: 'cancelled',
    });
  });

  it('shows a paid order that was then cancelled as paid, so the customer knows a refund is due', () => {
    const cancelled = { ...bank('PAID', { confirmedAt: at(5), cancelledAt: at(6) }), status: 'CANCELLED' as const };
    expect(progressSteps(cancelled)[1]).toEqual({
      label: 'Payment received',
      detail: '17 Dec, 10:00 am',
      state: 'done',
    });
  });
});

describe('the date card (tracking)', () => {
  const order = (over: object = {}, progress: object = {}) => ({
    status: 'PENDING_CONFIRMATION' as const,
    paymentMethod: 'COD' as const,
    paymentStatus: 'UNPAID' as const,
    totalPaisa: 160_000,
    progress: { ...base, ...progress },
    ...over,
  });

  it('has each step’s time to stamp, and the parcel’s number on its own', () => {
    const shipped = { confirmedAt: at(5), shippedAt: at(6), courier: 'TCS', trackingNo: '7712345' };
    expect(journey(order({ status: 'CONFIRMED' }, shipped))).toEqual([
      { label: 'Order placed', at: at(4), note: null, state: 'done' },
      { label: 'Confirmed with you', at: at(5), note: null, state: 'done' },
      { label: 'With the courier', at: at(6), note: 'TCS', trackingNo: '7712345', state: 'current' },
      { label: 'Delivered', at: null, note: 'You pay the rider when it arrives', state: 'upcoming' },
    ]);
  });

  it('stamps Pakistan’s date and time, wherever the server is', () => {
    expect(stampOf('2026-12-17T18:30:00.000Z')).toEqual({ day: '17 Dec', time: '11:30 pm' });
    expect(stampOf('2026-12-17T19:30:00.000Z')).toEqual({ day: '18 Dec', time: '12:30 am' });
    expect(stampOf('2027-01-03T04:05:00.000Z').day).toBe('03 Jan');
  });

  it('says what is left to pay, and to whom', () => {
    expect(trackMoney(order())).toEqual({ label: 'To pay the rider', amount: 'Rs 1,600' });
    expect(trackMoney(order({ status: 'COMPLETED' }, { deliveredAt: at(7) }))!.label).toBe('Paid to the rider');
    expect(trackMoney(order({ paymentMethod: 'BANK_TRANSFER' }))!.label).toBe('To pay by bank transfer');
    expect(trackMoney(order({ paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID' }))!.label).toBe(
      'Paid by bank transfer',
    );
  });

  it('asks for nothing once the order is cancelled, or when a code covered all of it', () => {
    expect(trackMoney(order({ totalPaisa: 0 }))).toBeNull();
    expect(trackMoney(order({ status: 'CANCELLED' }, { cancelledAt: at(7) }))).toBeNull();
  });
});
