import { describe, expect, it } from 'vitest';
import {
  bulkWorksSchema,
  salePriceFor,
  adminWorksQuerySchema,
  categoryInputSchema,
  categoryPatchSchema,
  contributorPatchSchema,
  editionEditSchema,
  editionInputSchema,
  editionPatchSchema,
  peopleQuerySchema,
  publisherPatchSchema,
  supplierFromPublisherSchema,
  supplierInputSchema,
  supplierPatchSchema,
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

describe('bulkWorksSchema (several books at once)', () => {
  const id = '0190f1e6-7b5c-7cc0-8000-00000000000a';
  it('hides or shows books, or moves or adds them to a category it names', () => {
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'hide' }).success).toBe(true);
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'move', categoryId: id }).success).toBe(true);
    const issues = (body: object) =>
      (bulkWorksSchema.safeParse(body).error?.issues ?? []).map((i) => [i.path.join('.'), i.message]);
    expect(issues({ ids: [id], action: 'add' })).toEqual([['categoryId', 'Choose a category']]);
    expect(issues({ ids: [], action: 'hide' })).toEqual([['ids', 'Tick the books first']]);
    expect(issues({ ids: Array.from({ length: 101 }, () => id), action: 'hide' })[0]?.[0]).toBe('ids');
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'delete' }).success).toBe(false);
  });

  it('puts books on sale at a whole percentage off, 1 to 90, or ends their sale', () => {
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'sale', percent: 15 }).success).toBe(true);
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'end-sale' }).success).toBe(true);
    const issues = (body: object) =>
      (bulkWorksSchema.safeParse(body).error?.issues ?? []).map((i) => [i.path.join('.'), i.message]);
    expect(issues({ ids: [id], action: 'sale' })).toEqual([['percent', 'Enter how much off: 1% to 90%']]);
    for (const percent of [0, 91, 12.5]) {
      expect(issues({ ids: [id], action: 'sale', percent })).toEqual([['percent', 'Enter how much off: 1% to 90%']]);
    }
  });
});

describe('bulkWorksSchema: Set stock', () => {
  const id = '0190f1e6-7b5c-7cc0-8000-00000000000a';
  it('sets a whole number of copies, 0 (none left) or more', () => {
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'stock', stockQty: 0 }).success).toBe(true);
    expect(bulkWorksSchema.safeParse({ ids: [id], action: 'stock', stockQty: 12 }).success).toBe(true);
    const issues = (body: object) =>
      (bulkWorksSchema.safeParse(body).error?.issues ?? []).map((i) => [i.path.join('.'), i.message]);
    for (const body of [{}, { stockQty: -1 }, { stockQty: 2.5 }, { stockQty: 1_000_001 }]) {
      expect(issues({ ids: [id], action: 'stock', ...body }), JSON.stringify(body)).toEqual([
        ['stockQty', 'Enter the copies in stock: a whole number from 0 to 1,000,000'],
      ]);
    }
  });
});

describe('salePriceFor (a bulk sale’s price)', () => {
  it('takes the percentage off, rounded down to the rupee', () => {
    expect(salePriceFor(100_000, 15)).toBe(85_000);
    // Rs 1,095 less 15% is Rs 930.75: Rs 930.
    expect(salePriceFor(109_500, 15)).toBe(93_000);
    expect(salePriceFor(125_000, 10)).toBe(112_500);
  });

  it('gives none when nothing would be left to pay', () => {
    expect(salePriceFor(150, 50)).toBeNull();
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
  supplierId: ID2,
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

  it('needs the supplier for a new edition', () => {
    for (const supplierId of [undefined, null, 'not-an-id']) {
      const res = editionInputSchema.safeParse({ ...edition, supplierId });
      expect(res.error?.issues).toEqual([
        expect.objectContaining({ path: ['supplierId'], message: 'Choose a supplier' }),
      ]);
    }
    expect(editionInputSchema.parse(edition).supplierId).toBe(ID2);
  });
});

describe('editionEditSchema (the editor saving an edition that exists)', () => {
  it('keeps an edition without a supplier saveable, and still checks the sale price', () => {
    expect(editionEditSchema.parse({ ...edition, supplierId: null }).supplierId).toBeNull();
    expect(editionEditSchema.parse(edition).supplierId).toBe(ID2);
    expect(editionEditSchema.safeParse({ ...edition, salePricePaisa: 146_000 }).error?.issues[0]?.path).toEqual([
      'salePricePaisa',
    ]);
  });
});

describe('editionPatchSchema', () => {
  it('takes any subset, such as just the stock or just the sale price', () => {
    expect(editionPatchSchema.parse({ stockQty: 12 })).toEqual({ stockQty: 12 });
    expect(editionPatchSchema.parse({ salePricePaisa: null })).toEqual({ salePricePaisa: null });
  });

  it('sets, changes or clears the supplier', () => {
    expect(editionPatchSchema.parse({ supplierId: ID })).toEqual({ supplierId: ID });
    expect(editionPatchSchema.parse({ supplierId: null })).toEqual({ supplierId: null });
    expect(editionPatchSchema.safeParse({ supplierId: 'penguin' }).success).toBe(false);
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

  it('narrows to the books with an edition from one supplier, or with one that has none yet', () => {
    expect(adminWorksQuerySchema.parse({ supplier: ID }).supplier).toBe(ID);
    expect(adminWorksQuerySchema.parse({ supplier: 'none' }).supplier).toBe('none');
    expect(adminWorksQuerySchema.parse({}).supplier).toBeUndefined();
    expect(adminWorksQuerySchema.safeParse({ supplier: 'penguin' }).success).toBe(false);
  });
});

describe('categoryInputSchema', () => {
  it('takes a category with defaults, and a typed address in lower case', () => {
    expect(categoryInputSchema.parse({ name: ' Poetry ', parentId: null })).toEqual({
      name: 'Poetry',
      nameUr: undefined,
      slug: undefined,
      parentId: null,
      sortOrder: 0,
      isActive: true,
    });
    expect(categoryInputSchema.parse({ name: 'Poetry', parentId: null, slug: ' Urdu-Poetry ' }).slug).toBe(
      'urdu-poetry',
    );
  });

  it('refuses an address with spaces or symbols, saying what it takes', () => {
    const result = categoryInputSchema.safeParse({ name: 'Poetry', parentId: null, slug: 'urdu poetry!' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Use lower-case letters, digits and hyphens, like literary-fiction');
  });
});

describe('categoryInputSchema order in menus', () => {
  it('says a mistyped order is not a whole number, instead of taking it as 0', () => {
    const result = categoryInputSchema.safeParse({ name: 'Poetry', parentId: null, sortOrder: Number('1o') });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Enter a whole number, like 0 or 10');
    expect(
      categoryInputSchema.safeParse({ name: 'Poetry', parentId: null, sortOrder: 2.5 }).error?.issues[0]?.message,
    ).toBe('Enter a whole number, like 0 or 10');
  });
});

describe('the edit schemas', () => {
  it('refuse a save that leaves out what it would otherwise wipe or reset', () => {
    const missing = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
      r.error?.issues.map((i) => i.path[0]);
    expect(missing(categoryPatchSchema.safeParse({ name: 'Poetry', parentId: null }))).toEqual([
      'nameUr',
      'sortOrder',
      'isActive',
    ]);
    expect(missing(contributorPatchSchema.safeParse({ name: 'Leo Tolstoy', aliases: [] }))).toEqual([
      'nameUr',
      'bio',
      'tagline',
    ]);
    expect(missing(supplierPatchSchema.safeParse({ name: 'Liberty Books' }))).toEqual([
      'contactName',
      'phone',
      'email',
      'city',
      'address',
      'notes',
    ]);
    expect(missing(publisherPatchSchema.safeParse({ name: 'Penguin' }))).toEqual(['nameUr']);
    expect(
      categoryPatchSchema.parse({ name: 'Poetry', nameUr: '', parentId: null, sortOrder: 2, isActive: false }),
    ).toMatchObject({ nameUr: null, sortOrder: 2, isActive: false });
  });
});

describe('contributorPatchSchema and publisherPatchSchema', () => {
  it('take every editable field, a blank Urdu name or bio being none', () => {
    expect(
      contributorPatchSchema.parse({
        name: 'James Clear',
        nameUr: '',
        bio: ' ',
        tagline: ' Author and speaker ',
        aliases: ['J. Clear'],
        slug: 'james-clear',
      }),
    ).toEqual({
      name: 'James Clear',
      nameUr: null,
      bio: null,
      tagline: 'Author and speaker',
      aliases: ['J. Clear'],
      slug: 'james-clear',
    });
    expect(
      contributorPatchSchema.safeParse({ name: 'X', nameUr: null, bio: null, tagline: 'x'.repeat(121), aliases: [] })
        .success,
    ).toBe(false);
    expect(publisherPatchSchema.parse({ name: 'Sang-e-Meel', nameUr: 'سنگ میل' })).toEqual({
      name: 'Sang-e-Meel',
      nameUr: 'سنگ میل',
      slug: undefined,
    });
    expect(publisherPatchSchema.safeParse({ name: 'X', extra: 1 }).success).toBe(false);
  });
});

describe("peopleQuerySchema (the admin's list of people)", () => {
  it('can narrow to people missing a photo or a bio', () => {
    expect(peopleQuerySchema.parse({ missing: 'photo' })).toEqual({ page: 1, missing: 'photo' });
    expect(peopleQuerySchema.parse({ q: 'tol', missing: 'bio', page: '2' })).toEqual({
      q: 'tol',
      missing: 'bio',
      page: 2,
    });
    expect(peopleQuerySchema.safeParse({ missing: 'books' }).success).toBe(false);
  });
});

describe('supplierInputSchema and supplierPatchSchema', () => {
  it('take a name alone (added from the book editor), or every detail, trimmed, a blank being none', () => {
    expect(supplierInputSchema.parse({ name: ' Liberty Books ' })).toEqual({ name: 'Liberty Books' });
    expect(
      supplierInputSchema.parse({
        name: 'Paramount Books',
        contactName: ' Imran ',
        phone: '+92 21 3456-7890',
        email: ' orders@paramount.example ',
        city: 'Karachi',
        address: '',
        notes: 'Pays on 30 days',
      }),
    ).toEqual({
      name: 'Paramount Books',
      contactName: 'Imran',
      phone: '+92 21 3456-7890',
      email: 'orders@paramount.example',
      city: 'Karachi',
      address: null,
      notes: 'Pays on 30 days',
    });
  });

  it('say what is wrong with a name, phone or email', () => {
    const message = (input: object) => supplierInputSchema.safeParse(input).error?.issues[0]?.message;
    expect(supplierInputSchema.safeParse({ name: ' ' }).error?.issues[0]?.path).toEqual(['name']);
    expect(message({ name: 'X', phone: 'call me' })).toBe('Enter a phone number, like 0300 1234567');
    expect(message({ name: 'X', phone: '12' })).toBe('Enter a phone number, like 0300 1234567');
    expect(message({ name: 'X', email: 'orders at paramount' })).toBe('Enter an email address, like name@example.com');
    expect(supplierInputSchema.safeParse({ name: 'X', extra: 1 }).success).toBe(false);
  });

  it('saves the whole supplier on an edit, blanks clearing the details', () => {
    expect(
      supplierPatchSchema.parse({
        name: 'Paramount',
        contactName: '',
        phone: ' ',
        email: '',
        city: 'Lahore',
        address: null,
        notes: '',
      }),
    ).toEqual({
      name: 'Paramount',
      contactName: null,
      phone: null,
      email: null,
      city: 'Lahore',
      address: null,
      notes: null,
    });
  });

  it("finds the supplier that is a publisher by the publisher's id", () => {
    expect(supplierFromPublisherSchema.parse({ publisherId: ID })).toEqual({ publisherId: ID });
    expect(supplierFromPublisherSchema.safeParse({ publisherId: 'penguin' }).success).toBe(false);
  });
});
