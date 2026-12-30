import { printRatesSchema, type PrintRates } from '@rp/shared/print';
import { describe, expect, it } from 'vitest';
import { examplePrices } from './print-examples';

// Made-up rates for the tests (as in packages/shared/src/print.test.ts): the store's real ones are set by staff.
const rates: PrintRates = printRatesSchema.parse({
  perPage: {
    bw: { '70w': 160, '80w': 190, '80c': 210 },
    std: { '70w': 600, '80w': 650, '80c': null },
    prem: { '70w': null, '80w': 1100, '80c': null },
  },
  size: { A5: 1000, '6x9': 1080, B5: 1250, A4: 1700 },
  binding: { paperback: 15_000, hardcover: 55_000, spiral: 18_000 },
  finish: { matte: 3_000, gloss: 2_000 },
  limits: { paperback: [24, 800], hardcover: [48, 800], spiral: [24, 300] },
  discounts: [
    { from: 10, percent: 10 },
    { from: 50, percent: 18 },
  ],
});

describe('examplePrices (Print on demand’s Example prices)', () => {
  it('prices four usual books from the real rates: one copy, and each of 25 (with its discount), in whole rupees', () => {
    const prices = examplePrices(rates);
    expect(prices.map(({ spec: _, ...price }) => price)).toEqual([
      { label: '200 pages, A5, paperback, black and white', one: 56_000, each: 50_400 },
      { label: '120 pages, A5, paperback, standard colour', one: 96_000, each: 86_400 },
      { label: '300 pages, A4, hardcover, black and white', one: 154_900, each: 139_400 },
      { label: '80 pages, A4, spiral, standard colour', one: 109_400, each: 98_500 },
    ]);
    // What each is, for its drawing: the paper and cover its price is for.
    expect(prices[2]!.spec).toEqual({
      pages: 300,
      size: 'A4',
      binding: 'hardcover',
      interior: 'bw',
      paper: '80w',
      finish: 'matte',
    });
  });

  it('leaves out a book the rates can’t make', () => {
    const noColour = { ...rates, perPage: { ...rates.perPage, std: { '70w': null, '80w': null, '80c': null } } };
    expect(examplePrices(noColour).map((r) => r.label)).toEqual([
      '200 pages, A5, paperback, black and white',
      '300 pages, A4, hardcover, black and white',
    ]);
  });
});
