import { describe, expect, it } from 'vitest';
import { authorLine, byLetter, initialsOf } from './author';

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

describe('initialsOf (in place of a photo)', () => {
  it('takes the first and last names’ letters, past anything that isn’t a letter', () => {
    expect(initialsOf('Bano Qudsia')).toBe('BQ');
    expect(initialsOf('George R. R. Martin')).toBe('GM');
    expect(initialsOf('Rumi')).toBe('R');
    expect(initialsOf('élif şafak')).toBe('ÉŞ');
    expect(initialsOf('  50 Cent ')).toBe('C');
    expect(initialsOf('123')).toBe('');
  });
});

describe('byLetter (Authors A–Z)', () => {
  const names = (list: string[]) => byLetter(list.map((name) => ({ name })));
  it('files authors under their first letter, A to Z, in the order given', () => {
    expect(names(['Bano Qudsia', 'andy weir', 'Ayesha Jalal'])).toEqual([
      { letter: 'A', anchor: 'letter-A', authors: [{ name: 'andy weir' }, { name: 'Ayesha Jalal' }] },
      { letter: 'B', anchor: 'letter-B', authors: [{ name: 'Bano Qudsia' }] },
    ]);
  });
  it('files an accented letter under the plain one, and any other script or number last, under #', () => {
    const groups = names(['فیض', 'Émile Zola', '50 Cent', 'Zadie Smith']);
    expect(groups.map((g) => [g.letter, g.anchor, g.authors.length])).toEqual([
      ['E', 'letter-E', 1],
      ['Z', 'letter-Z', 1],
      ['#', 'letter-other', 2],
    ]);
  });
});
