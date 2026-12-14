import { describe, expect, it } from 'vitest';
import { formatPakistaniMobile, normalizePakistaniMobile } from './phone';

describe('normalizePakistaniMobile', () => {
  it('accepts the ways people type a Pakistani mobile number', () => {
    for (const input of [
      '03001234567',
      '0300 1234567',
      '0300-1234567',
      '+92 300 1234567',
      '923001234567',
      '+923001234567',
      '0092 300 1234567',
    ]) {
      expect(normalizePakistaniMobile(input), input).toBe('+923001234567');
    }
  });

  it('accepts other mobile networks (03xx)', () => {
    expect(normalizePakistaniMobile('0345 9876543')).toBe('+923459876543');
    expect(normalizePakistaniMobile('0312-0000000')).toBe('+923120000000');
  });

  it('rejects landlines, wrong lengths and other countries', () => {
    for (const input of ['042 35761234', '0300123456', '030012345678', '+44 7700 900123', '3001234567', 'abc', '']) {
      expect(normalizePakistaniMobile(input), input).toBeNull();
    }
  });
});

describe('formatPakistaniMobile', () => {
  it('shows a normalized number the local way', () => {
    expect(formatPakistaniMobile('+923001234567')).toBe('0300 1234567');
  });

  it('rejects input that is not a normalized number', () => {
    expect(() => formatPakistaniMobile('03001234567')).toThrow(RangeError);
  });
});
