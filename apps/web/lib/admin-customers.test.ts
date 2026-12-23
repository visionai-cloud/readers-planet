import type { AdminCustomer } from '@rp/shared/admin-customers';
import { describe, expect, it } from 'vitest';
import {
  customerDay,
  customerOrdersHref,
  customerOrdersLine,
  customersApiPath,
  customersExportHref,
  customersHref,
  hasCustomerFilters,
  parseCustomersQuery,
  prepayNote,
  prepayView,
  whatsappChatHref,
} from './admin-customers';

const hamza: AdminCustomer = {
  phone: '+923001110001',
  name: 'Hamza Ali',
  city: 'Lahore',
  email: null,
  account: false,
  orders: 4,
  delivered: 2,
  refused: 1,
  cancelled: 1,
  spentPaisa: 370_000,
  firstOrderAt: '2026-11-01T10:00:00.000Z',
  lastOrderAt: '2026-12-14T10:00:00.000Z',
  prepay: { on: false, staff: null },
};

describe('the customers list address', () => {
  it('reads each value on its own, dropping bad ones', () => {
    expect(parseCustomersQuery({})).toEqual({ sort: 'recent', page: 1 });
    expect(
      parseCustomersQuery({ q: ' sana ', city: 'Karachi', refused: '1', account: 'yes', sort: 'spent', page: '3' }),
    ).toEqual({ q: 'sana', city: 'Karachi', refused: '1', account: 'yes', sort: 'spent', page: 3 });
    expect(
      parseCustomersQuery({ refused: 'yes', account: 'maybe', sort: 'name', page: '0', city: ['a', 'b'] }),
    ).toEqual({ sort: 'recent', page: 1 });
  });

  it('leaves defaults out of links, and carries the search and filters to the API and the export', () => {
    expect(customersHref({ sort: 'recent', page: 1 })).toBe('/admin/customers');
    const q = parseCustomersQuery({
      q: 'sana',
      city: 'Karachi',
      refused: '1',
      account: 'no',
      sort: 'orders',
      page: '2',
    });
    expect(customersHref(q)).toBe('/admin/customers?q=sana&city=Karachi&refused=1&account=no&sort=orders&page=2');
    expect(customersApiPath(q)).toBe('v1/admin/customers?q=sana&city=Karachi&refused=1&account=no&sort=orders&page=2');
    // Every page of the list: no page number.
    expect(customersExportHref(q)).toBe(
      '/api/v1/admin/customers/export?q=sana&city=Karachi&refused=1&account=no&sort=orders',
    );
    expect(customersApiPath(parseCustomersQuery({}))).toBe('v1/admin/customers?sort=recent&page=1');
  });

  it('knows when a filter is set (the Clear link)', () => {
    expect(hasCustomerFilters(parseCustomersQuery({ sort: 'spent' }))).toBe(false);
    expect(hasCustomerFilters(parseCustomersQuery({ refused: '1' }))).toBe(true);
    expect(hasCustomerFilters(parseCustomersQuery({ account: 'yes' }))).toBe(true);
    expect(hasCustomerFilters(parseCustomersQuery({ city: 'Multan' }))).toBe(true);
  });
});

describe('a customer’s details', () => {
  it('sums up their orders, leaving out what never happened', () => {
    expect(customerOrdersLine(hamza)).toBe('4 orders · 2 delivered · 1 refused · 1 cancelled');
    expect(customerOrdersLine({ ...hamza, orders: 1, delivered: 0, refused: 0, cancelled: 0 })).toBe('1 order');
  });

  it('links to their orders and a WhatsApp chat', () => {
    expect(customerOrdersHref(hamza)).toBe('/admin/orders?view=all&q=0300+1110001');
    expect(whatsappChatHref(hamza.phone)).toBe('https://wa.me/923001110001');
  });

  it('shows days in Pakistan', () => {
    // 20:00 UTC on the 1st is the morning of the 2nd in Pakistan.
    expect(customerDay('2026-12-01T20:00:00.000Z')).toBe('2 Dec 2026');
  });
});

describe('prepayNote (under the customer’s Prepay only switch)', () => {
  const at = '2026-12-22T20:00:00.000Z'; // 23 Dec in Pakistan
  it('says why the number must pay first, or doesn’t, and who chose', () => {
    expect(prepayNote({ on: false, staff: null })).toBe(
      'Pays on delivery or by bank transfer. Set by itself after 2 refused parcels.',
    );
    expect(prepayNote({ on: true, staff: null })).toBe(
      'Set by itself after 2 refused parcels. Checkout offers bank transfer only.',
    );
    expect(prepayNote({ on: true, staff: { choice: 'on', by: 'Ayesha', at } })).toBe(
      'Set by Ayesha on 23 Dec 2026. Checkout offers bank transfer only.',
    );
    expect(prepayNote({ on: false, staff: { choice: 'lifted', by: 'Ayesha', at } })).toBe(
      'Lifted by Ayesha on 23 Dec 2026: pays on delivery again until another parcel comes back.',
    );
    // The staff member's account has gone.
    expect(prepayNote({ on: true, staff: { choice: 'on', by: null, at } })).toBe(
      'Set by staff on 23 Dec 2026. Checkout offers bank transfer only.',
    );
  });
});

describe('prepayView (what the Prepay only switch shows)', () => {
  const before = { on: true, staff: null };
  const answer = { on: false, staff: { choice: 'lifted' as const, by: 'Ayesha', at: '2026-12-23T10:00:00.000Z' } };

  it('shows the save’s answer until the refreshed list comes, then the list, whatever it says', () => {
    const saved = { local: answer, seen: before };
    expect(prepayView(saved, before)).toBe(saved);
    // A colleague's change landed meanwhile: the list wins, even though it differs from the save.
    const refreshed = { on: true, staff: null };
    expect(prepayView(saved, refreshed)).toEqual({ local: null, seen: refreshed });
  });
});
