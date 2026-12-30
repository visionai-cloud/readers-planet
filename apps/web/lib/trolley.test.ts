import { describe, expect, it } from 'vitest';
import { MOST_ON_TROLLEY, onTrolley, trolleyPlace } from './trolley';

describe('trolleyPlace', () => {
  const places = (n: number) => Array.from({ length: n }, (_, i) => trolleyPlace(i, n));

  it('stands one book in the middle of the upper shelf', () => {
    expect(places(1)).toEqual([{ x: 318, shelf: 'upper' }]);
  });

  it('fills the upper shelf first, then the lower, each row in the middle', () => {
    const eight = places(8);
    expect(eight.map((p) => p.shelf)).toEqual([...Array(6).fill('upper'), 'lower', 'lower']);
    for (const shelf of ['upper', 'lower'] as const) {
      const row = eight.filter((p) => p.shelf === shelf).map((p) => p.x);
      expect((row[0]! + row.at(-1)!) / 2).toBe(318);
    }
  });

  it('keeps every book between the trolley’s posts, and off its neighbours', () => {
    for (let n = 1; n <= MOST_ON_TROLLEY; n++) {
      const row = places(n).filter((p) => p.shelf === 'upper');
      expect(Math.min(...row.map((p) => p.x))).toBeGreaterThan(78 + 32);
      expect(Math.max(...row.map((p) => p.x))).toBeLessThan(538 - 32);
      row.slice(1).forEach((p, i) => expect(p.x - row[i]!.x).toBeGreaterThan(65));
    }
  });
});

describe('onTrolley', () => {
  const books = (...ids: string[]) => ids.map((id) => ({ id }));
  const ids = (list: { id: string; leaving: boolean }[]) => list.map((b) => (b.leaving ? `(${b.id})` : b.id));

  it('shows what is in the cart', () => {
    expect(ids(onTrolley([], books('a', 'b')))).toEqual(['a', 'b']);
  });

  it('keeps a book that has just been taken out, on its way off', () => {
    const before = onTrolley([], books('a', 'b', 'c'));
    expect(ids(onTrolley(before, books('a', 'c')))).toEqual(['a', 'c', '(b)']);
  });

  it('brings it back in its place when it is put back', () => {
    const gone = onTrolley(onTrolley([], books('a', 'b', 'c')), books('a', 'c'));
    expect(ids(onTrolley(gone, books('a', 'b', 'c')))).toEqual(['a', 'b', 'c']);
  });

  it('has room for twelve: the rest are in the list only', () => {
    const many = books(...Array.from({ length: 15 }, (_, i) => `b${i}`));
    expect(onTrolley([], many)).toHaveLength(MOST_ON_TROLLEY);
  });
});
