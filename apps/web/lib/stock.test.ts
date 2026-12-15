import { describe, expect, it } from 'vitest';
import { stockStatus } from './stock';

describe('stockStatus', () => {
  it('is in stock', () => {
    expect(stockStatus({ state: 'in_stock', canBuy: true })).toEqual({ label: 'In stock', tone: 'ok' });
  });

  it('gives the wait for on-order books in weeks, rounded up, or days under a week', () => {
    const onOrder = (etaDays?: number) => stockStatus({ state: 'on_order', canBuy: true, etaDays }).label;
    expect(onOrder(21)).toBe('On order, about 3 weeks');
    expect(onOrder(10)).toBe('On order, about 2 weeks');
    expect(onOrder(7)).toBe('On order, about 1 week');
    expect(onOrder(5)).toBe('On order, about 5 days');
    expect(onOrder(1)).toBe('On order, about 1 day');
    expect(onOrder()).toBe('On order');
    // The catalog allows 0; "about 0 days" would be nonsense.
    expect(onOrder(0)).toBe('On order');
    expect(stockStatus({ state: 'on_order', canBuy: true }).tone).toBe('warn');
  });

  it('gives the release date of a pre-order, as stored (no time-zone shift)', () => {
    expect(stockStatus({ state: 'preorder', canBuy: true, releaseDate: '2027-01-20' })).toEqual({
      label: 'Pre-order, out 20 Jan 2027',
      tone: 'pre',
    });
    expect(stockStatus({ state: 'preorder', canBuy: true }).label).toBe('Pre-order');
  });

  it('is out of stock, or not available when out of print', () => {
    expect(stockStatus({ state: 'out_of_stock', canBuy: false })).toEqual({ label: 'Out of stock', tone: 'out' });
    expect(stockStatus({ state: 'unavailable', canBuy: false })).toEqual({ label: 'Not available', tone: 'out' });
  });
});
