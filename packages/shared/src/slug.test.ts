import { describe, expect, it } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
  it('makes lowercase, hyphenated URL parts', () => {
    expect(slugify('Atomic Habits')).toBe('atomic-habits');
    expect(slugify('Thinking, Fast and Slow')).toBe('thinking-fast-and-slow');
  });

  it('drops accents', () => {
    expect(slugify('Héctor García')).toBe('hector-garcia');
  });

  it('collapses punctuation and trims hyphens', () => {
    expect(slugify('  --Peer-e-Kamil (Urdu)!! ')).toBe('peer-e-kamil-urdu');
    expect(slugify("The Kite Runner's Guide & Notes")).toBe('the-kite-runners-guide-notes');
  });

  it('returns an empty string when nothing Latin is left, so callers must fall back', () => {
    expect(slugify('راجہ گدھ')).toBe('');
  });

  it('caps the length without cutting a word in half', () => {
    const slug = slugify('word '.repeat(40), 30);
    expect(slug.length).toBeLessThanOrEqual(30);
    expect(slug.endsWith('-')).toBe(false);
    expect(slug).toMatch(/^(word-)*word$/);
  });
});
