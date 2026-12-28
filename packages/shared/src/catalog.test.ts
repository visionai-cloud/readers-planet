import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { availabilityOf, effectivePrice } from './catalog';
import { listQuerySchema } from './catalog-query';

describe('availabilityOf', () => {
  it('is in stock whenever there is stock, whatever the supply', () => {
    expect(availabilityOf({ stockQty: 3, supply: 'ON_ORDER', etaDays: 21, releaseDate: null })).toEqual({
      state: 'in_stock',
      canBuy: true,
    });
  });

  it('is on order with the expected wait when out of stock but orderable', () => {
    expect(availabilityOf({ stockQty: 0, supply: 'ON_ORDER', etaDays: 21, releaseDate: null })).toEqual({
      state: 'on_order',
      canBuy: true,
      etaDays: 21,
    });
  });

  it('is a pre-order with the release date', () => {
    expect(
      availabilityOf({ stockQty: 0, supply: 'PREORDER', etaDays: null, releaseDate: new Date('2027-01-20T00:00:00Z') }),
    ).toEqual({
      state: 'preorder',
      canBuy: true,
      releaseDate: '2027-01-20',
    });
  });

  it('is out of stock (notify me) for stocked titles with none left', () => {
    expect(availabilityOf({ stockQty: 0, supply: 'STOCKED', etaDays: null, releaseDate: null })).toEqual({
      state: 'out_of_stock',
      canBuy: false,
    });
  });

  it('is unavailable when out of print', () => {
    expect(availabilityOf({ stockQty: 0, supply: 'OUT_OF_PRINT', etaDays: null, releaseDate: null })).toEqual({
      state: 'unavailable',
      canBuy: false,
    });
  });
});

describe('effectivePrice', () => {
  it('uses the sale price and reports what it was and the percentage off', () => {
    expect(effectivePrice({ pricePaisa: 146_000, salePricePaisa: 109_500 })).toEqual({
      pricePaisa: 109_500,
      wasPaisa: 146_000,
      percentOff: 25,
    });
  });

  it('uses the normal price when there is no sale', () => {
    expect(effectivePrice({ pricePaisa: 120_000, salePricePaisa: null })).toEqual({ pricePaisa: 120_000 });
  });

  it('rounds the percentage down, so a badge never overstates the discount', () => {
    expect(effectivePrice({ pricePaisa: 100_000, salePricePaisa: 75_500 }).percentOff).toBe(24);
    expect(effectivePrice({ pricePaisa: 1_000, salePricePaisa: 4 }).percentOff).toBe(99);
  });

  it("doesn't show a 0% discount", () => {
    expect(effectivePrice({ pricePaisa: 100_000, salePricePaisa: 99_900 })).toEqual({
      pricePaisa: 99_900,
      wasPaisa: 100_000,
    });
  });
});

describe('listQuerySchema', () => {
  it('reads the Goodreads rating filter as a whole number of stars and up, 1 to 4', () => {
    expect(listQuerySchema.parse({ rating: '4' }).rating).toBe(4);
    expect(listQuerySchema.parse({ rating: '' }).rating).toBeUndefined();
    for (const rating of ['0', '5', '3.5', 'four']) {
      expect(listQuerySchema.safeParse({ rating }).success, rating).toBe(false);
    }
  });

  it('applies defaults', () => {
    expect(listQuerySchema.parse({})).toEqual({ sort: 'newest', page: 1, pageSize: 24, facets: true });
    expect(listQuerySchema.parse({ facets: 'false' }).facets).toBe(false);
  });

  it('reads comma-separated filters and numbers from a query string', () => {
    expect(
      listQuerySchema.parse({
        category: 'fiction/classics',
        language: 'en,ur',
        format: 'PAPERBACK',
        availability: 'in_stock,on_order',
        publisher: 'a,b',
        priceMin: '50000',
        page: '2',
        pageSize: '48',
        sort: 'price_asc',
      }),
    ).toEqual({
      category: 'fiction/classics',
      language: ['en', 'ur'],
      format: ['PAPERBACK'],
      availability: ['in_stock', 'on_order'],
      publisher: ['a', 'b'],
      priceMin: 50_000,
      sort: 'price_asc',
      page: 2,
      pageSize: 48,
      facets: true,
    });
  });

  it('treats empty values as not set (a filter form with blank price boxes)', () => {
    expect(listQuerySchema.parse({ priceMin: '', priceMax: ' ', language: '', category: '' })).toEqual({
      sort: 'newest',
      page: 1,
      pageSize: 24,
      facets: true,
    });
  });

  it('accepts repeated keys as well as comma lists, and removes duplicates', () => {
    expect(listQuerySchema.parse({ language: ['en', 'ur,fr', 'en'] }).language).toEqual(['en', 'ur', 'fr']);
    expect(listQuerySchema.parse({ publisher: Array(25).fill('a') }).publisher).toEqual(['a']);
  });

  it('accepts language codes with subtags, as stored on editions', () => {
    expect(listQuerySchema.parse({ language: 'pa-Arab,en-GB' }).language).toEqual(['pa-Arab', 'en-GB']);
  });

  it('searches with q, sorting by relevance unless another sort is asked for', () => {
    expect(listQuerySchema.parse({ q: '  atomic ' })).toMatchObject({ q: 'atomic', sort: 'relevance' });
    expect(listQuerySchema.parse({ q: 'atomic', sort: 'price_asc' }).sort).toBe('price_asc');
    expect(listQuerySchema.parse({}).sort).toBe('newest');
  });

  it('rejects one-letter searches and relevance without a search', () => {
    expect(listQuerySchema.safeParse({ q: 'a' }).success).toBe(false);
    // Two tatweels, or two vowel marks: two characters typed, nothing left after folding.
    expect(listQuerySchema.safeParse({ q: 'ــ' }).success).toBe(false);
    expect(listQuerySchema.safeParse({ q: '\u064B\u064C' }).success).toBe(false);
    expect(listQuerySchema.safeParse({ sort: 'relevance' }).success).toBe(false);
  });

  it('rejects bad values', () => {
    for (const bad of [
      { sort: 'random' },
      { pageSize: '100' },
      { page: '0' },
      { page: '501' },
      { category: '../etc' },
      { language: 'english' },
      { format: 'SCROLL' },
      { priceMin: '-1' },
      { priceMin: '500', priceMax: '100' },
    ]) {
      expect(listQuerySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('package entry points', () => {
  it('keeps zod out of everything the storefront imports (main entry and catalog.ts)', async () => {
    const main = await import('./index');
    expect(Object.keys(main)).toContain('formatPKR');
    expect(Object.keys(main)).not.toContain('listQuerySchema');
    for (const file of ['./index.ts', './catalog.ts', './money.ts', './phone.ts', './isbn.ts', './slug.ts']) {
      expect(readFileSync(new URL(file, import.meta.url), 'utf8'), file).not.toMatch(/from 'zod'/);
    }
  });
});
