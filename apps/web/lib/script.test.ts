import { describe, expect, it } from 'vitest';
import { inArabicScript } from './script';

describe('inArabicScript', () => {
  it('knows Urdu from English, also when they are mixed', () => {
    expect(inArabicScript('پیرِ کامل')).toBe(true);
    expect(inArabicScript('Raja Gidh راجہ گدھ')).toBe(true);
    expect(inArabicScript('Peer-e-Kamil 2')).toBe(false);
    expect(inArabicScript('')).toBe(false);
  });
});
