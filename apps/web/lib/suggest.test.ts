import { describe, expect, it, vi } from 'vitest';
import { canSuggest, closestMatches, highlight, shorterSearches, suggestOptions, suggestUrl } from './suggest';

describe('canSuggest', () => {
  it('asks only once there are 2 letters, as the API requires (Urdu marks do not count)', () => {
    expect(canSuggest('a')).toBe(false);
    expect(canSuggest(' at ')).toBe(true);
    expect(canSuggest('ًٌ')).toBe(false);
    expect(canSuggest('x'.repeat(101))).toBe(false);
  });
});

describe('suggestUrl', () => {
  it('calls the API on this site, trimmed and encoded', () => {
    expect(suggestUrl(' پیر ')).toBe('/api/v1/search/suggest?q=' + encodeURIComponent('پیر'));
  });
});

describe('suggestOptions', () => {
  it('lists books, then authors, then a way to see all results, each with a unique id and its page', () => {
    const options = suggestOptions('atomic', {
      works: [
        {
          slug: 'atomic-habits',
          title: 'Atomic Habits',
          titleUr: null,
          rating: null,
          authors: [{ slug: 'james-clear', name: 'James Clear' }],
          edition: {
            id: 'e1',
            format: 'PAPERBACK',
            languageCode: 'en',
            coverPath: null,
            price: { pricePaisa: 109_500 },
            availability: { state: 'in_stock', canBuy: true },
          },
        },
      ],
      authors: [{ slug: 'james-clear', name: 'James Clear', nameUr: null, workCount: 2 }],
    });
    expect(options.map(({ id, kind, href }) => ({ id, kind, href }))).toEqual([
      { id: 'suggest-book-atomic-habits', kind: 'book', href: '/books/atomic-habits' },
      { id: 'suggest-author-james-clear', kind: 'author', href: '/authors/james-clear' },
      { id: 'suggest-all', kind: 'all', href: '/search?q=atomic' },
    ]);
  });

  it('still offers the full search when nothing matched', () => {
    expect(suggestOptions('zzz', { works: [], authors: [] })).toEqual([
      { id: 'suggest-all', kind: 'all', href: '/search?q=zzz', query: 'zzz' },
    ]);
  });
});

describe('highlight', () => {
  it('marks where the words typed appear in a title, whatever their case', () => {
    expect(highlight('Atomic Habits', 'atom')).toEqual([
      { text: 'Atom', match: true },
      { text: 'ic Habits', match: false },
    ]);
    expect(highlight('The Power of Habit', 'habit')).toEqual([
      { text: 'The Power of ', match: false },
      { text: 'Habit', match: true },
    ]);
  });

  it('marks each word typed, and nothing when none appears', () => {
    expect(highlight('Atomic Habits', 'habits atomic')).toEqual([
      { text: 'Atomic', match: true },
      { text: ' ', match: false },
      { text: 'Habits', match: true },
    ]);
    expect(highlight('Dune', 'xyz')).toEqual([{ text: 'Dune', match: false }]);
  });
});

describe('shorterSearches (a search that found nothing)', () => {
  it('tries the first words, then the last ones, longest first, each a search the API takes', () => {
    expect(shorterSearches('raja gid hardcover sang e meel')).toEqual([
      'raja gid hardcover sang e',
      'gid hardcover sang e meel',
      'raja gid hardcover sang',
      'hardcover sang e meel',
      'raja gid hardcover',
      'sang e meel',
      'raja gid',
      'e meel',
      'raja',
      'meel',
    ]);
  });

  it('has nothing shorter for one word, and leaves out words too short to search', () => {
    expect(shorterSearches('habits')).toEqual([]);
    expect(shorterSearches('  atomic   habits ')).toEqual(['atomic', 'habits']);
    expect(shorterSearches('a habits')).toEqual(['habits']);
  });
});

describe('closestMatches (a search that found nothing)', () => {
  const found = (total: number) => ({ total, items: [] });

  it('asks two shorter searches at a time and stops once two have books', async () => {
    const search = vi.fn(async (q: string) => (q === 'raja gid hardcover sang e' ? found(0) : found(3)));
    const closest = await closestMatches('raja gid hardcover sang e meel', search);
    expect(closest.map((c) => c.q)).toEqual(['gid hardcover sang e meel', 'raja gid hardcover sang']);
    expect(search).toHaveBeenCalledTimes(4);
    const first = vi.fn(async () => found(2));
    await closestMatches('raja gid hardcover', first);
    expect(first).toHaveBeenCalledTimes(2);
  });

  it('asks at most four, and leaves out failures and empty answers', async () => {
    const search = vi.fn(async (q: string) => (q === 'gidh' ? null : found(0)));
    expect(await closestMatches('one two three four five', search)).toEqual([]);
    expect(search).toHaveBeenCalledTimes(4);
  });
});
