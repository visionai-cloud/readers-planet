import { describe, expect, it } from 'vitest';
import { adminCustomersQuerySchema, customerNoteSchema } from './admin-customers';

describe('adminCustomersQuerySchema', () => {
  it('lists everyone, most recent order first, from page 1', () => {
    expect(adminCustomersQuerySchema.parse({})).toEqual({ sort: 'recent', page: 1 });
  });

  it('takes a search, a city, the refused and account filters and a sort', () => {
    expect(
      adminCustomersQuerySchema.parse({
        q: ' Hamza ',
        city: 'Lahore',
        refused: '1',
        account: 'no',
        sort: 'spent',
        page: '2',
      }),
    ).toEqual({ q: 'Hamza', city: 'Lahore', refused: '1', account: 'no', sort: 'spent', page: 2 });
  });

  it('refuses values it doesn’t know', () => {
    for (const bad of [{ refused: 'true' }, { account: 'maybe' }, { sort: 'name' }, { page: '0' }, { q: ' ' }]) {
      expect(adminCustomersQuerySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('customerNoteSchema', () => {
  it('takes a number in any form and the notes, trimmed; blank clears them', () => {
    expect(customerNoteSchema.parse({ phone: '0300-1234567', note: '  Refused 2 Nov: ordered by mistake. ' })).toEqual({
      phone: '+923001234567',
      note: 'Refused 2 Nov: ordered by mistake.',
    });
    expect(customerNoteSchema.parse({ phone: '+923001234567', note: '   ' })).toEqual({
      phone: '+923001234567',
      note: null,
    });
  });

  it('refuses a number that isn’t a mobile, and notes over 1,000 characters', () => {
    const bad = customerNoteSchema.safeParse({ phone: '042 1234567', note: 'x'.repeat(1001) });
    expect(bad.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['phone', 'Enter a mobile number, like 0300 1234567'],
      ['note', 'Keep notes under 1,000 characters'],
    ]);
  });
});
