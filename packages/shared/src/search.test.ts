import { describe, expect, it } from 'vitest';
import { foldUrdu, isSearchText, searchTerm } from './search';

describe('searchTerm', () => {
  it('trims, collapses spaces and lowercases for matching', () => {
    expect(searchTerm('  Atomic   Habits ')).toEqual({
      text: 'atomic habits',
      contains: '%atomic habits%',
      startsWith: 'atomic habits%',
    });
  });

  it('spots an ISBN typed with hyphens or spaces, or as ISBN-10', () => {
    expect(searchTerm('978-0-7352-1129-2').isbn).toBe('9780735211292');
    expect(searchTerm('0-306-40615-2').isbn).toBe('9780306406157');
    expect(searchTerm('atomic').isbn).toBeUndefined();
  });

  it('escapes LIKE wildcards so % and _ are searched literally', () => {
    expect(searchTerm('100% love_story').contains).toBe('%100\\% love\\_story%');
    expect(searchTerm('a\\b').contains).toBe('%a\\\\b%');
  });

  it('folds Urdu so it matches however it was typed: no vowel marks, Urdu letters for Arabic-keyboard ones', () => {
    expect(searchTerm(' پیرِ کامل ').text).toBe('پیر کامل');
    expect(searchTerm('پير كامل').text).toBe('پیر کامل');
  });

  it('caps the length at 100 characters', () => {
    expect(searchTerm('x'.repeat(150)).text).toHaveLength(100);
  });
});

describe('foldUrdu', () => {
  it('removes vowel marks (zer, zabar, pesh, tashdeed…), superscript alef and tatweel', () => {
    expect(foldUrdu('پیرِ کامِل')).toBe('پیر کامل');
    expect(foldUrdu('مُحَمَّد')).toBe('محمد');
    expect(foldUrdu('اللّٰہ')).toBe('اللہ');
    expect(foldUrdu('کــتاب')).toBe('کتاب');
  });

  it('maps Arabic-keyboard letters to the Urdu ones', () => {
    expect(foldUrdu('ي ى ك ه أ إ')).toBe('ی ی ک ہ ا ا');
    expect(foldUrdu('ۂ ۓ')).toBe('ہ ے');
  });

  it('collapses spaces and lowercases Latin text, leaving it otherwise alone', () => {
    expect(foldUrdu('  Atomic   HABITS ')).toBe('atomic habits');
  });

  it('trims every kind of whitespace at the ends, like the database function', () => {
    expect(foldUrdu('\tپیر کامل\n')).toBe('پیر کامل');
    expect(foldUrdu('\u00A0پیر\u00A0\u00A0کامل ')).toBe('پیر کامل');
  });

  it('folds yeh with hamza the same whether typed as one letter or as yeh plus hamza', () => {
    expect(foldUrdu('ک\u06CC\u0654ی')).toBe(foldUrdu('ک\u0626ی'));
    expect(foldUrdu('ک\u0626ی')).toBe('ک\u0626ی');
  });
});

describe('isSearchText', () => {
  it('is the one rule for search text: 2 to 100 characters once trimmed, at least 2 left after folding Urdu', () => {
    expect(isSearchText('at')).toBe(true);
    expect(isSearchText('  atomic habits ')).toBe(true);
    expect(isSearchText('پیر کامل')).toBe(true);
    expect(isSearchText('a')).toBe(false);
    expect(isSearchText(' a ')).toBe(false);
    expect(isSearchText('ًٌ')).toBe(false);
    expect(isSearchText('x'.repeat(100))).toBe(true);
    expect(isSearchText('x'.repeat(101))).toBe(false);
  });
});
