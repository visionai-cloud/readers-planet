import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

describe('contrastRatio (WCAG 2)', () => {
  it('matches the reference extremes', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('is the same whichever colour is in front', () => {
    expect(contrastRatio('#172033', '#F2B33D')).toBeCloseTo(contrastRatio('#F2B33D', '#172033'), 10);
  });

  it('matches known mid-grey values', () => {
    // #777777 on white is the classic "just fails AA" example (4.48:1).
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  it('accepts 3-digit hex and rejects anything else', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
    expect(() => contrastRatio('red', '#000')).toThrow(TypeError);
  });
});
