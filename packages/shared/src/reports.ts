// The admin's Reports page (design: admin/reports.html): the period asked for, the days it covers, and the API's
// answer. Imports zod: server and admin pages only.
import { z } from 'zod';
import type { PaymentMethod } from './checkout';

export const REPORT_PERIODS = ['30d', 'month', '90d'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];
export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  '30d': 'Last 30 days',
  month: 'This month',
  '90d': 'Last 90 days',
};

/** GET /api/v1/admin/reports?period= */
export const reportQuerySchema = z.object({ period: z.enum(REPORT_PERIODS).default('30d') }).strict();
export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Pakistan days, both included (YYYY-MM-DD). */
export interface DayRange {
  from: string;
  to: string;
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(day(s).getTime() + n * 86_400_000));

/**
 * The days a report covers to `today`, and the days it is compared with: the last 30 or 90 days and as many just
 * before; this month and the same days of last month (all of it, when last month was shorter).
 */
export function reportRanges(period: ReportPeriod, today: string): { current: DayRange; previous: DayRange } {
  if (period === 'month') {
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const lastMonthStart = new Date(Date.UTC(y, m - 2, 1));
    const lastMonthDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
    return {
      current: { from: iso(new Date(Date.UTC(y, m - 1, 1))), to: today },
      previous: {
        from: iso(lastMonthStart),
        to: iso(new Date(Date.UTC(y, m - 2, Math.min(d, lastMonthDays)))),
      },
    };
  }
  const days = period === '30d' ? 30 : 90;
  const from = addDays(today, -(days - 1));
  return {
    current: { from, to: today },
    previous: { from: addDays(from, -days), to: addDays(from, -1) },
  };
}

/** A figure for the period, and for the period before. */
export interface ReportFigure {
  now: number;
  before: number;
}

/** A city's COD parcels shows in Returned to origin by city from this many sent, so one refusal isn't a rate. */
export const MIN_CITY_SENT = 10;

/** GET /api/v1/admin/reports: the period's figures (orders by the day they were placed; Pakistan days). */
export interface AdminReport {
  period: ReportPeriod;
  current: DayRange;
  previous: DayRange;
  /** Orders placed, not cancelled (as the dashboard counts them): what they come to (paisa), and how many. */
  sales: ReportFigure;
  orders: ReportFigure;
  /** Print jobs paid in the days: what they came to (paisa). */
  printSales: ReportFigure;
  /** Of the orders placed in the days and sent, the share the courier brought back (percent, one decimal). */
  returned: { now: number | null; before: number | null };
  /** Cash-on-delivery orders placed in the days, by how far they got. */
  codFunnel: { placed: number; confirmed: number; shipped: number; delivered: number; returned: number };
  /** Orders placed in the days, not cancelled, by how they pay; the most first. */
  payments: { method: PaymentMethod; orders: number }[];
  /** COD orders placed in the days and sent, by city (from MIN_CITY_SENT sent), the highest share returned first. */
  returnsByCity: { city: string; sent: number; returned: number }[];
  /** The ten books with the most copies in orders placed in the days, not cancelled. */
  topBooks: { slug: string; title: string; coverPath: string | null; copies: number; salesPaisa: number }[];
}
