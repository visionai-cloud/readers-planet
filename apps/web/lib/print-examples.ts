import { printPrice, type PrintRates, type PrintSpec } from '@rp/shared/print';

/** How many copies the table's second column is for (design: PrintService.dc.html, "25 copies, each"). */
export const EXAMPLE_COPIES = 25;

const EXAMPLES: { label: string; spec: Omit<PrintSpec, 'copies' | 'paper' | 'finish'> }[] = [
  {
    label: '200 pages, A5, paperback, black and white',
    spec: { pages: 200, size: 'A5', binding: 'paperback', interior: 'bw' },
  },
  {
    label: '120 pages, A5, paperback, standard colour',
    spec: { pages: 120, size: 'A5', binding: 'paperback', interior: 'std' },
  },
  {
    label: '300 pages, A4, hardcover, black and white',
    spec: { pages: 300, size: 'A4', binding: 'hardcover', interior: 'bw' },
  },
  {
    label: '80 pages, A4, spiral, standard colour',
    spec: { pages: 80, size: 'A4', binding: 'spiral', interior: 'std' },
  },
];

/**
 * Print on demand's Example prices, from the rates staff set (never typed in): four usual books on 80 gsm white with a
 * matte cover, the price of one copy and of each of 25 (after its discount), in paisa, rounded to whole rupees. A book
 * the rates can't make is left out.
 */
export function examplePrices(
  rates: PrintRates,
): { label: string; spec: Omit<PrintSpec, 'copies'>; one: number; each: number }[] {
  return EXAMPLES.flatMap(({ label, spec }) => {
    const base = { ...spec, paper: '80w' as const, finish: 'matte' as const };
    const one = printPrice(rates, { ...base, copies: 1 });
    const many = printPrice(rates, { ...base, copies: EXAMPLE_COPIES });
    if (!one.ok || !many.ok) return [];
    return [{ label, spec: base, one: one.totalPaisa, each: Math.round(many.totalPaisa / EXAMPLE_COPIES / 100) * 100 }];
  });
}
