import { describe, expect, it } from 'vitest';
import {
  adminOrdersQuerySchema,
  allowedActions,
  returnSchema,
  shipSchema,
  whatsappConfirmHref,
  zoneInputSchema,
} from './admin-orders';

describe('allowedActions for bank transfer', () => {
  const bank = (
    paymentStatus: 'UNPAID' | 'AWAITING_VERIFICATION' | 'PAID',
    status: 'PENDING_CONFIRMATION' | 'CONFIRMED',
  ) => allowedActions({ status, fulfilmentStatus: 'UNFULFILLED', paymentMethod: 'BANK_TRANSFER', paymentStatus });

  it('waits for the receipt, then lets staff mark the payment received (which confirms it) or reject the receipt', () => {
    expect(bank('UNPAID', 'PENDING_CONFIRMATION')).toEqual(['cancel']);
    // Not cancelled while a receipt waits: the money may have arrived, so staff settle the receipt first.
    expect(bank('AWAITING_VERIFICATION', 'PENDING_CONFIRMATION')).toEqual(['verify-payment', 'reject-payment']);
    expect(bank('PAID', 'CONFIRMED')).toEqual(['ship', 'cancel']);
    // Cancelled after it was paid: a refund is owed.
    expect(
      allowedActions({
        status: 'CANCELLED',
        fulfilmentStatus: 'UNFULFILLED',
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
      }),
    ).toEqual(['mark-refunded']);
  });
});

describe('allowedActions', () => {
  it('follows an order from confirmation to delivery, with cancelling possible until it ships', () => {
    expect(allowedActions({ status: 'PENDING_CONFIRMATION', fulfilmentStatus: 'UNFULFILLED' })).toEqual([
      'confirm',
      'cancel',
    ]);
    expect(allowedActions({ status: 'CONFIRMED', fulfilmentStatus: 'UNFULFILLED' })).toEqual(['ship', 'cancel']);
    // With the courier: delivered, or the parcel came back (refused at the door, not home).
    expect(allowedActions({ status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' })).toEqual(['deliver', 'return']);
    expect(allowedActions({ status: 'COMPLETED', fulfilmentStatus: 'DELIVERED' })).toEqual([]);
    expect(allowedActions({ status: 'CANCELLED', fulfilmentStatus: 'UNFULFILLED' })).toEqual([]);
  });

  it('closes a returned parcel: nothing left for cash on delivery, a refund to settle if it was paid', () => {
    const returned = { status: 'CANCELLED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' } as const;
    expect(allowedActions({ ...returned, paymentMethod: 'COD', paymentStatus: 'UNPAID' })).toEqual([]);
    expect(allowedActions({ ...returned, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID' })).toEqual([
      'mark-refunded',
    ]);
  });

  it('asks what happened to a parcel that came back', () => {
    expect(returnSchema.parse({ reason: ' Refused at the door ' })).toEqual({ reason: 'Refused at the door' });
    expect(returnSchema.safeParse({ reason: ' ' }).success).toBe(false);
    expect(returnSchema.safeParse({ reason: 'x'.repeat(301) }).success).toBe(false);
  });
});

describe('whatsappConfirmHref', () => {
  it('opens a chat with the customer, with the confirmation message written for staff to send', () => {
    const href = whatsappConfirmHref({
      phone: '+923001234567',
      customerName: 'Hamza Ali',
      number: 10532,
      totalPaisa: 124_500,
    });
    expect(href.startsWith('https://wa.me/923001234567?text=')).toBe(true);
    expect(decodeURIComponent(href.split('text=')[1]!)).toBe(
      'Assalam o alaikum Hamza Ali, this is Readers Planet about your order RP-10532 (cash on delivery, Rs 1,245). Can you confirm the order and your address, so we can send it?',
    );
  });
});

describe('whatsappConfirmHref for an order paid online', () => {
  const online = (paymentStatus: 'PAID' | 'AWAITING_VERIFICATION') =>
    decodeURIComponent(
      whatsappConfirmHref({
        phone: '+923001234567',
        customerName: 'Sana',
        number: 10533,
        totalPaisa: 100_000,
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus,
      }).split('text=')[1]!,
    );

  it('says paid only once the payment is in, never before', () => {
    expect(online('PAID')).toContain('your order RP-10533 (paid, Rs 1,000)');
    expect(online('AWAITING_VERIFICATION')).toContain('your order RP-10533 (payment not received yet, Rs 1,000)');
  });
});

describe('the ship request', () => {
  it('needs the courier; the tracking number is optional (some couriers give it later)', () => {
    expect(shipSchema.parse({ courier: ' TCS ', trackingNo: '' })).toEqual({ courier: 'TCS', trackingNo: null });
    expect(shipSchema.safeParse({ courier: '' }).success).toBe(false);
  });
});

describe('a delivery zone', () => {
  const zone = {
    name: 'Lahore',
    cities: [' Lahore ', ''],
    firstKgPaisa: 15_000,
    extraKgPaisa: 5_000,
    freeOverPaisa: null,
    codAllowed: true,
    etaMinDays: 1,
    etaMaxDays: 2,
  };

  it('trims its cities and drops blank ones', () => {
    expect(zoneInputSchema.parse(zone)).toMatchObject({ cities: ['Lahore'] });
  });

  it('refuses a city listed twice, and a delivery time that ends before it starts', () => {
    const result = zoneInputSchema.safeParse({ ...zone, cities: ['Lahore', 'lahore'], etaMinDays: 3, etaMaxDays: 2 });
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['cities', 'Each city is listed once'],
      ['etaMaxDays', 'The longest delivery time can’t be shorter than the shortest'],
    ]);
  });
});

describe('adminOrdersQuerySchema days', () => {
  it('takes real days only, never rolling an impossible one over to the next month', () => {
    const ok = (from: string) => adminOrdersQuerySchema.safeParse({ from }).success;
    expect(ok('2026-12-01')).toBe(true);
    expect(ok('2028-02-29')).toBe(true);
    expect(ok('2026-02-29')).toBe(false);
    expect(ok('2026-02-31')).toBe(false);
    expect(ok('2026-13-01')).toBe(false);
    expect(ok('2026-12-1')).toBe(false);
  });
});
