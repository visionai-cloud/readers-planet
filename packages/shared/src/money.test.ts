import { describe, expect, it } from 'vitest';
import { formatPKR, parseRupeesToPaisa } from './money';

describe('formatPKR', () => {
  it('shows whole rupees with thousands separators', () => {
    expect(formatPKR(109_500)).toBe('Rs 1,095');
    expect(formatPKR(412_000_000)).toBe('Rs 4,120,000');
  });

  it('shows small and zero amounts', () => {
    expect(formatPKR(0)).toBe('Rs 0');
    expect(formatPKR(500)).toBe('Rs 5');
  });

  it('shows paisa only when there are any', () => {
    expect(formatPKR(109_550)).toBe('Rs 1,095.50');
    expect(formatPKR(109_505)).toBe('Rs 1,095.05');
  });

  it('puts the minus sign before Rs for negative amounts such as discounts', () => {
    expect(formatPKR(-50_000)).toBe('−Rs 500');
  });

  it('rejects amounts that are not whole paisa', () => {
    expect(() => formatPKR(1095.5)).toThrow(RangeError);
    expect(() => formatPKR(Number.NaN)).toThrow(RangeError);
    expect(() => formatPKR(Number.MAX_SAFE_INTEGER + 2)).toThrow(RangeError);
  });
});

describe('parseRupeesToPaisa', () => {
  it('parses whole rupees, with or without separators and the Rs prefix', () => {
    expect(parseRupeesToPaisa('1095')).toBe(109_500);
    expect(parseRupeesToPaisa('1,095')).toBe(109_500);
    expect(parseRupeesToPaisa('Rs 1,095')).toBe(109_500);
    expect(parseRupeesToPaisa('  Rs. 2,450 ')).toBe(245_000);
  });

  it('parses up to two decimal places without floating-point error', () => {
    expect(parseRupeesToPaisa('1095.5')).toBe(109_550);
    expect(parseRupeesToPaisa('0.29')).toBe(29);
    expect(parseRupeesToPaisa('1.10')).toBe(110);
  });

  it('returns null for anything that is not a non-negative rupee amount', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '1,0,95', '12e3', 'Rs', '1 095']) {
      expect(parseRupeesToPaisa(bad), bad).toBeNull();
    }
  });
});
