import { describe, expect, it } from 'vitest';
import { changeTone, percentChange, pointsChange, rangeLabel, reportsHref, share } from './admin-reports';

describe('percentChange (a figure against the period before)', () => {
  it('signs the change, with a true minus, rounded to a whole percent', () => {
    expect(percentChange({ now: 114, before: 100 })).toEqual({ text: '+14%', direction: 'up' });
    expect(percentChange({ now: 97, before: 100 })).toEqual({ text: '−3%', direction: 'down' });
    expect(percentChange({ now: 1002, before: 1000 })).toEqual({ text: '0%', direction: 'flat' });
  });

  it('has nothing to say when the period before had nothing', () => {
    expect(percentChange({ now: 5, before: 0 })).toBeNull();
  });
});

describe('pointsChange (a rate against the period before)', () => {
  it('gives the difference in points, one decimal', () => {
    expect(pointsChange(7.4, 8.5)).toEqual({ text: '−1.1 pts', direction: 'down' });
    expect(pointsChange(9, 7.5)).toEqual({ text: '+1.5 pts', direction: 'up' });
    expect(pointsChange(4, 4)).toEqual({ text: '0 pts', direction: 'flat' });
    expect(pointsChange(4, null)).toBeNull();
    expect(pointsChange(null, 4)).toBeNull();
  });
});

describe('changeTone', () => {
  it('reads a change as good or bad news: more sales are good, more returned parcels bad', () => {
    expect(changeTone({ text: '+14%', direction: 'up' }, true)).toBe('good');
    expect(changeTone({ text: '−3%', direction: 'down' }, true)).toBe('bad');
    expect(changeTone({ text: '−1.1 pts', direction: 'down' }, false)).toBe('good');
    expect(changeTone({ text: '0%', direction: 'flat' }, true)).toBe('flat');
  });
});

describe('rangeLabel', () => {
  it('names the days as briefly as reads well', () => {
    expect(rangeLabel({ from: '2026-12-01', to: '2026-12-24' })).toBe('1–24 Dec 2026');
    expect(rangeLabel({ from: '2026-11-25', to: '2026-12-24' })).toBe('25 Nov – 24 Dec 2026');
    expect(rangeLabel({ from: '2026-12-26', to: '2027-01-24' })).toBe('26 Dec 2026 – 24 Jan 2027');
    expect(rangeLabel({ from: '2026-12-24', to: '2026-12-24' })).toBe('24 Dec 2026');
  });
});

describe('share and reportsHref', () => {
  it('gives a whole-number share, nothing of nothing being 0', () => {
    expect(share(646, 820)).toBe(79);
    expect(share(0, 0)).toBe(0);
  });

  it('keeps the default period out of the address', () => {
    expect(reportsHref('30d')).toBe('/admin/reports');
    expect(reportsHref('month')).toBe('/admin/reports?period=month');
  });
});
