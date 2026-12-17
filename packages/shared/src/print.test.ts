import { describe, expect, it } from 'vitest';
import { fitPages, PRINT_MOVES, printJobSchema, printPrice, printRatesSchema, type PrintRates } from './print';

// Made-up rates for the tests: the store's real ones are set by staff.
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
    { from: 200, percent: 25 },
  ],
});
const spec = {
  pages: 200,
  size: 'A5',
  binding: 'paperback',
  interior: 'bw',
  paper: '80w',
  finish: 'matte',
  copies: 1,
} as const;

describe('printPrice', () => {
  it('prices the pages by inside, paper and size, then binding and cover, in whole rupees', () => {
    // 200 × Rs 1.90 = Rs 380; + Rs 150 binding + Rs 30 matte = Rs 560.
    expect(printPrice(rates, spec)).toEqual({
      ok: true,
      printingPaisa: 38_000,
      bindingPaisa: 18_000,
      perCopyPaisa: 56_000,
      discountPercent: 0,
      discountPaisa: 0,
      totalPaisa: 56_000,
    });
    // A4 × 1.7: 200 × 1.90 × 1.7 = Rs 646.
    expect(printPrice(rates, { ...spec, size: 'A4' })).toMatchObject({ printingPaisa: 64_600 });
    // 101 pages print as 102: Rs 193.80 rounds to Rs 194.
    expect(printPrice(rates, { ...spec, pages: 101 })).toMatchObject({ printingPaisa: 19_400 });
  });

  it('takes the biggest quantity discount reached', () => {
    expect(printPrice(rates, { ...spec, copies: 9 })).toMatchObject({ discountPercent: 0, totalPaisa: 504_000 });
    expect(printPrice(rates, { ...spec, copies: 50 })).toMatchObject({
      discountPercent: 18,
      discountPaisa: 504_000,
      totalPaisa: 2_296_000,
    });
  });

  it('says why a book can’t be made as chosen', () => {
    expect(printPrice(rates, { ...spec, binding: 'spiral', pages: 400 })).toEqual({
      ok: false,
      field: 'pages',
      message: 'A spiral book has 24 to 300 pages',
    });
    expect(printPrice(rates, { ...spec, interior: 'std', paper: '80c' })).toMatchObject({ ok: false, field: 'paper' });
  });
});

describe('fitPages', () => {
  it('rounds odd counts up to a whole sheet and keeps within the binding', () => {
    expect(fitPages(rates, 'paperback', 101)).toBe(102);
    expect(fitPages(rates, 'paperback', 3)).toBe(24);
    expect(fitPages(rates, 'spiral', 900)).toBe(300);
  });
});

describe('printRatesSchema', () => {
  it('needs discounts in order and sensible page limits', () => {
    const bad = printRatesSchema.safeParse({
      ...rates,
      limits: { ...rates.limits, spiral: [300, 24] },
      discounts: [
        { from: 50, percent: 18 },
        { from: 10, percent: 10 },
      ],
    });
    expect(bad.error?.issues.map((i) => i.path.join('.'))).toEqual(['limits.spiral', 'discounts']);
  });
});

describe('printJobSchema', () => {
  it('takes the book, the customer and the address, with the phone in one form', () => {
    const job = printJobSchema.parse({
      ...spec,
      requestId: '0190f1e6-7b5c-7cc0-8000-000000000001',
      title: ' My Novel ',
      customerName: 'Sana',
      phone: '0300 1234567',
      email: '',
      city: 'Lahore',
      area: 'Gulberg',
      line1: 'House 1',
    });
    expect(job).toMatchObject({ title: 'My Novel', phone: '+923001234567', email: null, note: null });
  });
});

describe('PRINT_MOVES', () => {
  it('lets a job be cancelled until it is printing, and never moves a finished one', () => {
    expect(PRINT_MOVES.AWAITING_PAYMENT).toContain('CANCELLED');
    expect(PRINT_MOVES.PRINTING).not.toContain('CANCELLED');
    expect(PRINT_MOVES.DELIVERED).toEqual([]);
  });
});
