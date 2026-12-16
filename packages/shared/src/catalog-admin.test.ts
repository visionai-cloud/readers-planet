import { describe, expect, it } from 'vitest';
import {
  adminWorksQuerySchema,
  editionInputSchema,
  editionPatchSchema,
  saleProblem,
  workInputSchema,
  workPatchSchema,
} from './catalog-admin';

const ID = '01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f';
const ID2 = '01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e10';

describe('workInputSchema', () => {
  it('accepts a new book, trimming text and storing blanks as not set', () => {
    expect(
      workInputSchema.parse({
        title: '  Atomic Habits ',
        titleUr: ' ',
        originalLanguage: 'en',
        description: '',
        contributors: [{ contributorId: ID, role: 'AUTHOR' }],
        categories: { primary: ID, others: [ID2] },
      }),
    ).toEqual({
      title: 'Atomic Habits',
      titleUr: null,
      originalLanguage: 'en',
      description: null,
      isActive: true,
      contributors: [{ contributorId: ID, role: 'AUTHOR' }],
      categories: { primary: ID, others: [ID2] },
    });
  });

  it('allows a book with no category yet (it stays out of the store until it has one)', () => {
    expect(workInputSchema.parse({ title: 'Draft', originalLanguage: 'ur', categories: null }).categories).toBeNull();
  });

  it('rejects bad values with the field named', () => {
    const bad = (input: object) => workInputSchema.safeParse({ title: 'T', originalLanguage: 'en', ...input });
    expect(bad({ title: ' ' }).success).toBe(false);
    expect(bad({ originalLanguage: 'English' }).success).toBe(false);
    // The column holds 8 characters.
    expect(bad({ originalLanguage: 'pa-Arab-PK' }).success).toBe(false);
    expect(bad({ slug: 'Not A Slug' }).success).toBe(false);
    expect(bad({ categories: { primary: ID, others: [ID] } }).error?.issues[0]?.path).toEqual(['categories', 'others']);
    expect(
      bad({
        contributors: [
          { contributorId: ID, role: 'AUTHOR' },
          { contributorId: ID, role: 'AUTHOR' },
        ],
      }).success,
    ).toBe(false);
  });

  it('accepts the same person in two roles (author and translator)', () => {
    const res = workInputSchema.safeParse({
      title: 'T',
      originalLanguage: 'en',
      contributors: [
        { contributorId: ID, role: 'AUTHOR' },
        { contributorId: ID, role: 'TRANSLATOR' },
      ],
    });
    expect(res.success).toBe(true);
  });
});

describe('workPatchSchema', () => {
  it('takes any subset of the fields, and nothing else', () => {
    expect(workPatchSchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(workPatchSchema.safeParse({ slug: 'new-slug', title: 'New' }).success).toBe(true);
    expect(workPatchSchema.safeParse({ createdAt: '2026-01-01' }).success).toBe(false);
  });
});

const edition = {
  titleAsPrinted: 'Atomic Habits',
  languageCode: 'en',
  format: 'PAPERBACK',
  publisherId: null,
  pricePaisa: 146_000,
};

describe('editionInputSchema', () => {
  it('fills defaults for a new edition, and normalises an ISBN typed with hyphens', () => {
    expect(editionInputSchema.parse({ ...edition, isbn13: '978-0-7352-1129-2' })).toMatchObject({
      isbn13: '9780735211292',
      salePricePaisa: null,
      stockQty: 0,
      supply: 'STOCKED',
      isDefault: false,
      isActive: true,
    });
    expect(editionInputSchema.parse({ ...edition, isbn13: '' }).isbn13).toBeNull();
  });

  it('rejects an ISBN that fails its check digit', () => {
    const res = editionInputSchema.safeParse({ ...edition, isbn13: '9780735211293' });
    expect(res.error?.issues[0]).toMatchObject({ path: ['isbn13'], message: 'Not a valid ISBN' });
  });

  it('needs a sale price below the normal price, and money in whole paisa', () => {
    expect(editionInputSchema.safeParse({ ...edition, salePricePaisa: 146_000 }).error?.issues[0]?.path).toEqual([
      'salePricePaisa',
    ]);
    expect(editionInputSchema.safeParse({ ...edition, salePricePaisa: 109_500 }).success).toBe(true);
    expect(editionInputSchema.safeParse({ ...edition, pricePaisa: 1095.5 }).success).toBe(false);
    expect(editionInputSchema.safeParse({ ...edition, stockQty: -1 }).success).toBe(false);
  });

  it('takes dates as YYYY-MM-DD', () => {
    expect(editionInputSchema.parse({ ...edition, releaseDate: '2027-01-20' }).releaseDate).toBe('2027-01-20');
    expect(editionInputSchema.safeParse({ ...edition, releaseDate: '20/01/2027' }).success).toBe(false);
  });
});

describe('editionPatchSchema', () => {
  it('takes any subset, such as just the stock or just the sale price', () => {
    expect(editionPatchSchema.parse({ stockQty: 12 })).toEqual({ stockQty: 12 });
    expect(editionPatchSchema.parse({ salePricePaisa: null })).toEqual({ salePricePaisa: null });
  });
});

describe('saleProblem', () => {
  it('checks the sale against the price, for a change that sends only one of them', () => {
    expect(saleProblem({ pricePaisa: 100_000, salePricePaisa: 90_000 })).toBeNull();
    expect(saleProblem({ pricePaisa: 100_000, salePricePaisa: null })).toBeNull();
    expect(saleProblem({ pricePaisa: 100_000, salePricePaisa: 100_000 })).toMatch(/below/);
  });
});

describe('adminWorksQuerySchema', () => {
  it('defaults to every book, newest first, 50 a page', () => {
    expect(adminWorksQuerySchema.parse({})).toEqual({ status: 'all', stock: 'any', page: 1, pageSize: 50 });
    expect(adminWorksQuerySchema.parse({ q: ' atomic ', status: 'hidden', stock: 'out', page: '2' })).toEqual({
      q: 'atomic',
      status: 'hidden',
      stock: 'out',
      page: 2,
      pageSize: 50,
    });
  });
});
