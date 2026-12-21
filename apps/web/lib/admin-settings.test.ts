import { describe, expect, it } from 'vitest';
import { paymentRows } from './admin-settings';

const zone = (codAllowed: boolean) => ({ codAllowed });
const account = (isActive: boolean) => ({ isActive });

describe('paymentRows', () => {
  it('shows each way to pay, in the design’s order, as the store offers it now', () => {
    const rows = paymentRows({
      zones: [zone(true), zone(false), zone(true)],
      accounts: [account(true), account(false)],
    });
    expect(rows.map((r) => r.method)).toEqual([
      'Cash on delivery',
      'Bank transfer',
      'JazzCash',
      'Easypaisa',
      'Debit and credit cards',
    ]);
    expect(rows[0]).toEqual({
      method: 'Cash on delivery',
      status: { label: 'On', tone: 'ok' },
      details: 'Taken in 2 of 3 delivery zones',
      link: { href: '/admin/delivery-zones', label: 'Delivery zones' },
    });
    expect(rows[1]).toEqual({
      method: 'Bank transfer',
      status: { label: 'On', tone: 'ok' },
      details: '1 account shown at checkout · receipt upload required',
      link: { href: '/admin/bank-accounts', label: 'Bank accounts' },
    });
    expect(rows[2]).toMatchObject({
      status: { label: 'Not yet', tone: 'neutral' },
      details: 'Waits for the merchant account',
    });
    expect(rows[3]).toMatchObject({ status: { label: 'Not yet', tone: 'neutral' } });
    expect(rows[4]).toMatchObject({ status: { label: 'Not in v1', tone: 'neutral' } });
    expect(rows[2]!.link).toBeUndefined();
  });

  it('says what to do when a method is off', () => {
    const none = paymentRows({ zones: [], accounts: [] });
    expect(none[0]).toMatchObject({ status: { label: 'Off', tone: 'bad' }, details: 'No delivery zones yet' });
    expect(none[1]).toMatchObject({ status: { label: 'Off', tone: 'warn' }, details: 'Add an account to offer it' });
    const noCod = paymentRows({ zones: [zone(false)], accounts: [account(false), account(true), account(true)] });
    expect(noCod[0]).toMatchObject({ status: { label: 'Off', tone: 'bad' }, details: 'No delivery zone takes it' });
    expect(noCod[1]!.details).toBe('2 accounts shown at checkout · receipt upload required');
  });
});
