import type { DayRange, ReportFigure, ReportPeriod } from '@rp/shared/reports';

// The admin's Reports page (design: admin/reports.html): how its figures compare with the period before, and its days.

export type Direction = 'up' | 'down' | 'flat';
export interface Change {
  text: string;
  direction: Direction;
}

const signed = (n: number, unit: string): Change =>
  n === 0
    ? { text: `0${unit}`, direction: 'flat' }
    : { text: `${n > 0 ? '+' : '−'}${Math.abs(n)}${unit}`, direction: n > 0 ? 'up' : 'down' };

/** `+14%` or `−3%` (a true minus) against the period before; null when that period had nothing to compare with. */
export function percentChange({ now, before }: ReportFigure): Change | null {
  if (before === 0) return null;
  return signed(Math.round(((now - before) / before) * 100), '%');
}

/** A rate's change in points (`−1.1 pts`); null when either period has no rate. */
export function pointsChange(now: number | null, before: number | null): Change | null {
  if (now == null || before == null) return null;
  const points = Math.round((now - before) * 10) / 10;
  return points === 0
    ? { text: '0 pts', direction: 'flat' }
    : { ...signed(points, ''), text: `${points > 0 ? '+' : '−'}${Math.abs(points).toFixed(1)} pts` };
}

/** Whether a change is good news: up is good for sales, bad for returned parcels. */
export const changeTone = (change: Change, upIsGood: boolean): 'good' | 'bad' | 'flat' =>
  change.direction === 'flat' ? 'flat' : (change.direction === 'up') === upIsGood ? 'good' : 'bad';

const parts = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return {
    day: d.getUTCDate(),
    month: d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }),
    year: d.getUTCFullYear(),
  };
};

/** `1–24 Dec 2026`, `25 Nov – 24 Dec 2026`, `26 Dec 2026 – 24 Jan 2027`: the days, as briefly as reads well. */
export function rangeLabel({ from, to }: DayRange): string {
  const a = parts(from);
  const b = parts(to);
  if (from === to) return `${b.day} ${b.month} ${b.year}`;
  if (a.year !== b.year) return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
  return `${a.day}–${b.day} ${b.month} ${b.year}`;
}

/** A whole-number share of a whole, for bars and their labels; nothing of nothing is 0. */
export const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** The page for a period; the last 30 days (the default) at its plain address. */
export const reportsHref = (period: ReportPeriod) =>
  period === '30d' ? '/admin/reports' : `/admin/reports?period=${period}`;
