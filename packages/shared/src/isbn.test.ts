import { describe, expect, it } from 'vitest';
import { normalizeIsbn } from './isbn';

describe('normalizeIsbn', () => {
  it('accepts a valid ISBN-13, with or without hyphens and spaces', () => {
    expect(normalizeIsbn('978-0-7352-1129-2')).toBe('9780735211292');
    expect(normalizeIsbn('978 0735211292')).toBe('9780735211292');
    expect(normalizeIsbn('9780735211292')).toBe('9780735211292');
  });

  it('converts a valid ISBN-10 to ISBN-13', () => {
    expect(normalizeIsbn('0-306-40615-2')).toBe('9780306406157');
    expect(normalizeIsbn('080442957X')).toBe('9780804429573');
    expect(normalizeIsbn('080442957x')).toBe('9780804429573');
  });

  it('accepts the 979 prefix', () => {
    expect(normalizeIsbn('979-10-90636-07-1')).toBe('9791090636071');
  });

  it('rejects bad check digits, wrong lengths and other prefixes', () => {
    for (const bad of ['9780735211293', '0306406153', '978073521129', '1234567890123', '97807352112X2', 'ISBN', '']) {
      expect(normalizeIsbn(bad), bad).toBeNull();
    }
  });
});
