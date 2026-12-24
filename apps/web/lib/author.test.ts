import { describe, expect, it } from 'vitest';
import { authorLine } from './author';

describe("authorLine (under an author's name)", () => {
  it('says who they are, how many books, and the languages they come in', () => {
    expect(authorLine({ tagline: 'Novelist and screenwriter', workCount: 14, languages: ['ur', 'en'] })).toBe(
      'Novelist and screenwriter · 14 books · in Urdu and English',
    );
    expect(authorLine({ tagline: null, workCount: 1, languages: ['en'] })).toBe('1 book · in English');
    expect(authorLine({ tagline: null, workCount: 1_250, languages: ['ur', 'en', 'ar'] })).toBe(
      '1,250 books · in Urdu, English and Arabic',
    );
    expect(authorLine({ tagline: null, workCount: 2, languages: [] })).toBe('2 books');
  });
});
