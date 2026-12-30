import { describe, expect, it } from 'vitest';
import { inkFill, inkLine, sample, type Pt } from './ink';

/** A path's points: it is written as steps from each to the next. */
const pointsOf = (d: string): [number, number][] => {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const points: [number, number][] = [];
  for (let i = 0; i < n.length; i += 2) {
    const [x, y] = points.at(-1) ?? [0, 0];
    points.push([x + n[i]!, y + n[i + 1]!]);
  }
  return points;
};

describe('sample (points along a line, for the pen)', () => {
  it('keeps every corner, and cuts long sides into even pieces', () => {
    const corner: Pt[] = [
      [0, 0],
      [30, 0],
      [30, 5],
    ];
    expect(sample(corner, 10)).toEqual([
      [0, 0],
      [10, 0],
      [20, 0],
      [30, 0],
      [30, 5],
    ]);
  });
});

describe('inkLine (a line in the store’s hand)', () => {
  const side: Pt[] = [
    [0, 50],
    [200, 50],
  ];
  it('is one closed shape about as thick as asked, thin at its ends', () => {
    const d = inkLine(side, { w: 4, seed: 3 });
    expect(d).toMatch(/^M[-\d. ]+l[-\d. ]+z$/);
    const ys = pointsOf(d).map(([, y]) => y);
    expect(Math.max(...ys)).toBeLessThan(54);
    expect(Math.min(...ys)).toBeGreaterThan(46);
    // Start: a point, not a square end.
    expect(Math.abs(ys[0]! - ys.at(-1)!)).toBeLessThan(2);
  });
  it('is the same every time for the same seed, on the server and in the browser, and another line for another', () => {
    expect(inkLine(side, { w: 2, seed: 7 })).toBe(inkLine(side, { w: 2, seed: 7 }));
    expect(inkLine(side, { w: 2, seed: 8 })).not.toBe(inkLine(side, { w: 2, seed: 7 }));
  });
  it('draws nothing for a line with no length', () => {
    expect(inkLine([[5, 5]], { w: 2, seed: 1 })).toBe('');
    expect(
      inkLine(
        [
          [5, 5],
          [5, 5],
        ],
        { w: 2, seed: 1 },
      ),
    ).toBe('');
  });
});

describe('inkFill', () => {
  it('is the plain shape, to one decimal', () => {
    expect(
      inkFill([
        [0, 0],
        [10.04, 0],
        [10, 9.96],
      ]),
    ).toBe('M0 0l10 0 0 10z');
    expect(
      pointsOf(
        inkFill([
          [5, 5],
          [-3.54, 12],
        ]),
      ),
    ).toEqual([
      [5, 5],
      [-3.5, 12],
    ]);
  });
});
