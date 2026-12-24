import { describe, expect, it } from 'vitest';
import { reportQuerySchema, reportRanges } from './reports';

describe('reportRanges (the days a report covers, and the days before it is compared with)', () => {
  it('takes the last 30 or 90 days to today, against as many days just before', () => {
    expect(reportRanges('30d', '2026-12-24')).toEqual({
      current: { from: '2026-11-25', to: '2026-12-24' },
      previous: { from: '2026-10-26', to: '2026-11-24' },
    });
    expect(reportRanges('90d', '2026-12-24')).toEqual({
      current: { from: '2026-09-26', to: '2026-12-24' },
      previous: { from: '2026-06-28', to: '2026-09-25' },
    });
  });

  it('takes this month to today, against the same days of last month', () => {
    expect(reportRanges('month', '2026-12-24')).toEqual({
      current: { from: '2026-12-01', to: '2026-12-24' },
      previous: { from: '2026-11-01', to: '2026-11-24' },
    });
    // Across a new year.
    expect(reportRanges('month', '2027-01-05')).toEqual({
      current: { from: '2027-01-01', to: '2027-01-05' },
      previous: { from: '2026-12-01', to: '2026-12-05' },
    });
    // Last month was shorter: all of it.
    expect(reportRanges('month', '2027-03-31')).toEqual({
      current: { from: '2027-03-01', to: '2027-03-31' },
      previous: { from: '2027-02-01', to: '2027-02-28' },
    });
    expect(reportRanges('month', '2028-03-30').previous).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
});

describe('reportQuerySchema', () => {
  it('reports the last 30 days unless another period is asked for', () => {
    expect(reportQuerySchema.parse({})).toEqual({ period: '30d' });
    expect(reportQuerySchema.parse({ period: 'month' })).toEqual({ period: 'month' });
    expect(reportQuerySchema.safeParse({ period: 'year' }).success).toBe(false);
  });
});
