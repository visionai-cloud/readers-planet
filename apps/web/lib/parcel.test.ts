import { describe, expect, it } from 'vitest';
import { labelFit, parcelBooks } from './parcel';

const address = (over: Record<string, string> = {}) => ({
  name: 'Ayesha Khan',
  line1: 'House 12, Street 4',
  area: 'Gulberg III',
  city: 'Lahore',
  phone: '0300 1234567',
  ...over,
});

describe('labelFit', () => {
  it('writes a short address in the largest letters', () => {
    expect(labelFit(address())).toEqual({ size: 15, cut: false });
    expect(labelFit({ name: '', line1: '', area: '', city: '', phone: '' })).toEqual({ size: 15, cut: false });
  });

  it('writes a longer one smaller, so all of it stays on the label', () => {
    const long = labelFit(
      address({
        line1: 'House 12-B, Second Floor, Street 4, Block C, near the old water tank',
        area: 'Model Town Extension',
      }),
    );
    expect(long.size).toBeLessThan(15);
    expect(long.size).toBeGreaterThanOrEqual(9);
    expect(long.cut).toBe(false);
  });

  it('never goes below what can be read: what still doesn’t fit is cut short', () => {
    expect(labelFit(address({ line1: 'x'.repeat(200), area: 'y'.repeat(100), name: 'z'.repeat(100) }))).toEqual({
      size: 9,
      cut: true,
    });
  });
});

describe('parcelBooks', () => {
  const line = (id: string, quantity: number) => ({ id, quantity });

  it('puts in up to two copies of each book, five books at most', () => {
    expect(parcelBooks([line('a', 1), line('b', 9)]).map((b) => b.id)).toEqual(['a', 'b', 'b']);
    expect(parcelBooks([line('a', 2), line('b', 2), line('c', 2)])).toHaveLength(5);
  });

  it('spreads them across the parcel, inside its sides', () => {
    for (let n = 1; n <= 5; n++) {
      const books = parcelBooks(Array.from({ length: n }, (_, i) => line(String(i), 1)));
      const xs = books.map((b) => b.x);
      expect((xs[0]! + xs.at(-1)!) / 2).toBeCloseTo(200);
      expect(Math.min(...xs)).toBeGreaterThan(36 + 25);
      expect(Math.max(...xs)).toBeLessThan(364 - 25);
    }
  });
});
