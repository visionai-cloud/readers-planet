import type { AVAILABILITY_FILTERS, Availability } from '@rp/shared/catalog';

export type StockTone = 'ok' | 'warn' | 'pre' | 'out';

/** The coloured dot before a stock line, for each tone. */
export const STOCK_DOT: Record<StockTone, string> = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' };

/** Names of the availability filters. */
export const AVAILABILITY_LABELS: Record<(typeof AVAILABILITY_FILTERS)[number], string> = {
  in_stock: 'In stock',
  on_order: 'On order',
  preorder: 'Pre-order',
  out_of_stock: 'Out of stock',
};

// Release dates are calendar dates (YYYY-MM-DD); format them in UTC so no time zone moves them a day.
const releaseDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** The text shown beside a stock dot, and the dot's colour (MASTER.md: colour is never the only signal). */
export function stockStatus(a: Availability): { label: string; tone: StockTone } {
  switch (a.state) {
    case 'in_stock':
      return { label: 'In stock', tone: 'ok' };
    case 'on_order': {
      if (!a.etaDays) return { label: 'On order', tone: 'warn' };
      const wait = a.etaDays < 7 ? plural(a.etaDays, 'day') : plural(Math.ceil(a.etaDays / 7), 'week');
      return { label: `On order, about ${wait}`, tone: 'warn' };
    }
    case 'preorder':
      return {
        label: a.releaseDate ? `Pre-order, out ${releaseDate.format(new Date(a.releaseDate))}` : 'Pre-order',
        tone: 'pre',
      };
    case 'out_of_stock':
      return { label: 'Out of stock', tone: 'out' };
    case 'unavailable':
      return { label: 'Not available', tone: 'out' };
  }
}
