import { describe, expect, it } from 'vitest';
import { adminCustomersQuerySchema } from './admin-customers';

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
