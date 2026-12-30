import { describe, expect, it } from 'vitest';
import { boundOnRight } from './edition';

describe('boundOnRight', () => {
  it('is true for languages read from the right, with or without a region', () => {
    for (const code of ['ur', 'ur-PK', 'ar', 'fa', 'sd', 'ps', 'UR']) expect(boundOnRight(code)).toBe(true);
  });

  it('goes by the script where a language has two (Punjabi in Shahmukhi or Gurmukhi)', () => {
    expect(boundOnRight('pa-Arab')).toBe(true);
    expect(boundOnRight('pa-Guru')).toBe(false);
    expect(boundOnRight('ur-Latn')).toBe(false);
  });

  it('is false for the rest, and for codes that only start the same', () => {
    for (const code of ['en', 'fr', 'arn', 'urh', '']) expect(boundOnRight(code)).toBe(false);
  });
});
