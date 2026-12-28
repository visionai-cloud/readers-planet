import { PHOTO_TOO_LARGE, type AdminCategory, type AdminEdition, type AdminWork } from '@rp/shared/catalog-admin';
import { describe, expect, it } from 'vitest';
import {
  bulkMessage,
  bulkStockQuestion,
  bookEditHref,
  booksApiPath,
  booksHref,
  categoryLabel,
  coverContentType,
  coverFileProblem,
  dataCheck,
  editionFieldErrors,
  editionBadge,
  editionFromForm,
  editionState,
  editionToForm,
  fieldErrors,
  languageOptions,
  parseBooksQuery,
  parseStock,
  stockFromServer,
  workFromForm,
  workToForm,
} from './admin-books';

const P1 = '11111111-1111-4111-8111-111111111111';
const C1 = '22222222-2222-4222-8222-222222222222';
const K1 = '33333333-3333-4333-8333-333333333333';
const K2 = '44444444-4444-4444-8444-444444444444';
const S1 = '55555555-5555-4555-8555-555555555555';

const edition = (over: Partial<AdminEdition> = {}): AdminEdition => ({
  id: 'e1',
  titleAsPrinted: 'Atomic Habits',
  titleAsPrintedUr: null,
  languageCode: 'en',
  format: 'PAPERBACK',
  publisher: { id: P1, name: 'Sample Press' },
  supplier: { id: S1, name: 'Liberty Books' },
  isbn13: '9780735211292',
  editionStatement: null,
  publishedOn: '2018-10-16',
  pages: 320,
  widthMm: null,
  heightMm: null,
  weightGrams: 380,
  coverPath: null,
  videoUrl: null,
  samplePages: [],
  pricePaisa: 146_000,
  salePricePaisa: 109_550,
  stockQty: 2,
  supply: 'STOCKED',
  etaDays: null,
  releaseDate: null,
  isDefault: true,
  isActive: true,
  ...over,
});

describe('the books list address', () => {
  it('reads the query, falling back to defaults for anything malformed', () => {
    expect(parseBooksQuery({})).toEqual({ status: 'all', stock: 'any', page: 1, pageSize: 50 });
    expect(parseBooksQuery({ q: '  habits ', status: 'hidden', stock: 'low', page: '3' })).toEqual({
      q: 'habits',
      status: 'hidden',
      stock: 'low',
      page: 3,
      pageSize: 50,
    });
    expect(parseBooksQuery({ q: '', status: 'nope', stock: ['low', 'out'], page: '-2' })).toEqual({
      status: 'all',
      stock: 'any',
      page: 1,
      pageSize: 50,
    });
  });

  it('leaves defaults out of links, and keeps the rest', () => {
    expect(booksHref({})).toBe('/admin/books');
    expect(booksHref({ q: 'peer e kamil', status: 'all', stock: 'out', page: 1 })).toBe(
      '/admin/books?q=peer+e+kamil&stock=out',
    );
    expect(booksHref({ status: 'hidden', page: 2 })).toBe('/admin/books?status=hidden&page=2');
  });

  it('keeps the supplier filter: one supplier, or the books with an edition that has none yet', () => {
    expect(parseBooksQuery({ supplier: S1 }).supplier).toBe(S1);
    expect(parseBooksQuery({ supplier: 'none' }).supplier).toBe('none');
    expect(parseBooksQuery({ supplier: 'liberty' }).supplier).toBeUndefined();
    expect(booksHref({ supplier: 'none', page: 2 })).toBe('/admin/books?supplier=none&page=2');
    expect(booksApiPath(parseBooksQuery({ supplier: S1, stock: 'low' }))).toBe(
      `v1/admin/catalog/works?stock=low&supplier=${S1}`,
    );
  });

  it('asks the API for the same page', () => {
    expect(booksApiPath(parseBooksQuery({ q: 'ایٹمی', page: '2' }))).toBe(
      'v1/admin/catalog/works?q=%D8%A7%DB%8C%D9%B9%D9%85%DB%8C&page=2',
    );
    expect(booksApiPath(parseBooksQuery({}))).toBe('v1/admin/catalog/works');
  });
});

describe('editionState', () => {
  it('says what staff need to act on, with a tone that is never the only signal', () => {
    expect(editionState(edition({ stockQty: 24 }))).toEqual({ label: '24 in stock', tone: 'ok' });
    expect(editionState(edition({ stockQty: 2 }))).toEqual({ label: 'Low: 2 left', tone: 'warn' });
    expect(editionState(edition({ stockQty: 1 }))).toEqual({ label: 'Low: 1 left', tone: 'warn' });
    expect(editionState(edition({ stockQty: 0 }))).toEqual({ label: 'Out of stock', tone: 'out' });
    expect(editionState(edition({ stockQty: 0, supply: 'ON_ORDER' }))).toEqual({ label: 'On order', tone: 'warn' });
    expect(editionState(edition({ stockQty: 0, supply: 'PREORDER' }))).toEqual({ label: 'Pre-order', tone: 'pre' });
    expect(editionState(edition({ stockQty: 0, supply: 'OUT_OF_PRINT' }))).toEqual({
      label: 'Out of print',
      tone: 'out',
    });
    expect(editionState(edition({ isActive: false }))).toEqual({ label: 'Hidden', tone: 'out' });
  });
});

describe('editionBadge', () => {
  it('names the state in a word or two for the list, beside the stock count it can leave out', () => {
    expect(editionBadge(edition({ stockQty: 24 }))).toEqual({ label: 'In stock', tone: 'ok' });
    expect(editionBadge(edition({ stockQty: 2 }))).toEqual({ label: 'Low', tone: 'warn' });
    expect(editionBadge(edition({ stockQty: 0 }))).toEqual({ label: 'Out of stock', tone: 'bad' });
    expect(editionBadge(edition({ stockQty: 0, supply: 'ON_ORDER' }))).toEqual({ label: 'On order', tone: 'info' });
    expect(editionBadge(edition({ stockQty: 0, supply: 'PREORDER' }))).toEqual({ label: 'Pre-order', tone: 'info' });
    expect(editionBadge(edition({ stockQty: 0, supply: 'OUT_OF_PRINT' }))).toEqual({
      label: 'Out of print',
      tone: 'neutral',
    });
    expect(editionBadge(edition({ stockQty: 9, isActive: false }))).toEqual({ label: 'Hidden', tone: 'neutral' });
  });
});

describe('stockFromServer (the stock field, when the list brings a count)', () => {
  const field = { shown: 2, known: null, was: 2, value: '2' };

  it('takes a count changed elsewhere, putting it in the box', () => {
    expect(stockFromServer(field, 5)).toEqual({ shown: 5, known: null, was: 5, value: '5' });
    expect(stockFromServer(field, 2)).toBe(field);
  });

  it('keeps a number typed since its own save when the refresh brings that save back, once', () => {
    // Saved 6, then typed 3 before the refresh came in.
    const typed = { shown: 2, known: 6, was: 6, value: '3' };
    expect(stockFromServer(typed, 6)).toEqual({ shown: 6, known: null, was: 6, value: '3' });
  });

  it('ends on the count the server has when a stale refresh lands before the current one', () => {
    // Saved 4, then 2; the refresh after the first save read 4 and lands after the second save.
    const afterTwo = { shown: 2, known: 2, was: 2, value: '2' };
    const stale = stockFromServer({ ...afterTwo, shown: 2 }, 4);
    expect(stale).toEqual({ shown: 4, known: null, was: 4, value: '4' });
    expect(stockFromServer(stale, 2)).toEqual({ shown: 2, known: null, was: 2, value: '2' });
  });

  it('takes a count that goes back to one this field once saved', () => {
    // Saved 6 (its refresh came in), an order took a copy (5), then it was cancelled (6 again).
    const saved = stockFromServer({ shown: 2, known: 6, was: 6, value: '6' }, 6);
    const five = stockFromServer(saved, 5);
    expect(stockFromServer(five, 6)).toEqual({ shown: 6, known: null, was: 6, value: '6' });
  });
});

describe('parseStock: what the bulk bar’s Copies accepts too', () => {
  it('refuses commas alone or in the wrong place, which would otherwise read as 0 or 12 copies', () => {
    expect(parseStock(',')).toBeNull();
    expect(parseStock(',,')).toBeNull();
    expect(parseStock('1,2')).toBeNull();
    expect(parseStock('')).toBeNull();
  });
});

describe('parseStock', () => {
  it('takes a whole number of copies, spaces around it allowed', () => {
    expect(parseStock('0')).toBe(0);
    expect(parseStock(' 12 ')).toBe(12);
    expect(parseStock('1000000')).toBe(1_000_000);
  });

  it('refuses anything else', () => {
    for (const bad of ['', ' ', '-1', '1.5', '1e3', '12a', '1,000', '1000001']) expect(parseStock(bad)).toBeNull();
  });
});

describe('bookEditHref', () => {
  it('opens the book, or one of its editions straight away', () => {
    expect(bookEditHref('w1')).toBe('/admin/books/w1');
    expect(bookEditHref('w1', 'e 1')).toBe('/admin/books/w1?edition=e+1');
  });
});

describe('fieldErrors', () => {
  it("puts the API's messages on the fields they name", () => {
    expect(
      fieldErrors([
        { path: 'body.isbn13', message: 'Another edition has this ISBN' },
        { path: 'body.contributors.1.contributorId', message: 'Person not found' },
        { path: 'body.isbn13', message: 'second message for the same field' },
      ]),
    ).toEqual({ isbn13: 'Another edition has this ISBN', contributors: 'Person not found' });
    expect(fieldErrors(undefined)).toEqual({});
  });
});

describe('the edition form', () => {
  it('shows an edition in rupees, and a new one from the book', () => {
    expect(editionToForm(edition())).toMatchObject({
      price: '1460',
      salePrice: '1095.50',
      stockQty: '2',
      pages: '320',
      widthMm: '',
      publishedOn: '2018-10-16',
      isbn13: '9780735211292',
      publisher: { id: P1, name: 'Sample Press' },
      supplier: { id: S1, name: 'Liberty Books' },
      isActive: true,
      makeDefault: true,
    });
    expect(
      editionToForm(undefined, { title: 'Peer-e-Kamil', titleUr: 'پیر کامل', originalLanguage: 'ur' }),
    ).toMatchObject({
      titleAsPrinted: 'Peer-e-Kamil',
      titleAsPrintedUr: 'پیر کامل',
      languageCode: 'ur',
      format: 'PAPERBACK',
      price: '',
      stockQty: '0',
      supply: 'STOCKED',
      supplier: null,
      isActive: true,
      makeDefault: false,
    });
  });

  it('needs a supplier for a new edition, and lets one added before suppliers save without', () => {
    const fresh = {
      ...editionToForm(undefined, { title: 'Mindset', titleUr: null, originalLanguage: 'en' }),
      price: '900',
    };
    expect(editionFromForm(fresh, true)).toEqual({ ok: false, errors: { supplier: 'Choose a supplier' } });
    expect(editionFromForm({ ...fresh, supplier: { id: S1, name: 'Liberty Books' } }, true)).toMatchObject({
      ok: true,
      data: { supplierId: S1, pricePaisa: 90_000 },
    });
    const older = editionToForm(edition({ supplier: null }));
    expect(editionFromForm(older)).toMatchObject({ ok: true, data: { supplierId: null } });
    expect(editionFieldErrors({ supplierId: 'This supplier does not exist' })).toEqual({
      supplier: 'This supplier does not exist',
    });
  });

  it('turns rupees into paisa and blanks into "not set"', () => {
    const form = { ...editionToForm(edition()), price: 'Rs 1,460', salePrice: '', pages: '', isbn13: '0-7352-1129-9' };
    const result = editionFromForm(form);
    expect(result).toMatchObject({
      ok: true,
      data: {
        pricePaisa: 146_000,
        salePricePaisa: null,
        pages: null,
        isbn13: '9780735211292',
        publisherId: P1,
        stockQty: 2,
        isDefault: true,
      },
    });
  });

  it('round-trips an edition unchanged', () => {
    const e = edition();
    const result = editionFromForm(editionToForm(e));
    expect(result.ok && result.data).toMatchObject({
      pricePaisa: e.pricePaisa,
      salePricePaisa: e.salePricePaisa,
      weightGrams: 380,
      publishedOn: '2018-10-16',
    });
  });

  it('says what is wrong next to each field', () => {
    const form = {
      ...editionToForm(edition()),
      titleAsPrinted: ' ',
      price: 'about 500',
      salePrice: '2000',
      pages: '12.5',
      isbn13: '123',
    };
    const result = editionFromForm(form);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual({
      titleAsPrinted: 'Enter the title as printed',
      price: 'Enter an amount in rupees, like 1,095',
      pages: 'Enter a whole number',
      isbn13: 'Not a valid ISBN',
    });
    const sale = editionFromForm({ ...editionToForm(edition()), salePrice: '1460' });
    expect(!sale.ok && sale.errors).toEqual({ salePrice: 'The sale price must be below the normal price' });
    expect(editionFromForm({ ...editionToForm(edition()), price: '' })).toMatchObject({
      ok: false,
      errors: { price: 'Enter the price' },
    });
  });

  it('keeps only the wait or release date that fits how the edition is supplied', () => {
    const base = { ...editionToForm(edition()), etaDays: '21', releaseDate: '2027-02-01' };
    expect(editionFromForm({ ...base, supply: 'ON_ORDER' })).toMatchObject({
      ok: true,
      data: { etaDays: 21, releaseDate: null },
    });
    expect(editionFromForm({ ...base, supply: 'PREORDER' })).toMatchObject({
      ok: true,
      data: { etaDays: null, releaseDate: '2027-02-01' },
    });
    expect(editionFromForm({ ...base, supply: 'STOCKED' })).toMatchObject({
      ok: true,
      data: { etaDays: null, releaseDate: null },
    });
  });

  it('only ever sets the default, never unsets it (the API moves it from the old one)', () => {
    const result = editionFromForm({ ...editionToForm(edition({ isDefault: false })), makeDefault: false });
    expect(result.ok && 'isDefault' in result.data).toBe(false);
    const made = editionFromForm({ ...editionToForm(edition({ isDefault: false })), makeDefault: true });
    expect(made.ok && made.data.isDefault).toBe(true);
  });
});

describe('the book form', () => {
  const work: AdminWork = {
    id: 'w1',
    slug: 'atomic-habits',
    title: 'Atomic Habits',
    titleUr: null,
    goodreads: null,
    originalLanguage: 'en',
    description: 'Small habits.',
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    contributors: [{ id: C1, slug: 'james-clear', name: 'James Clear', role: 'AUTHOR' }],
    categories: {
      primary: { id: K1, path: 'self-help', name: 'Self-help' },
      others: [{ id: K2, path: 'business', name: 'Business' }],
    },
    editions: [],
  };

  it('round-trips a book', () => {
    expect(workFromForm(workToForm(work))).toEqual({
      ok: true,
      data: {
        title: 'Atomic Habits',
        titleUr: null,
        slug: 'atomic-habits',
        originalLanguage: 'en',
        description: 'Small habits.',
        isActive: true,
        contributors: [{ contributorId: C1, role: 'AUTHOR' }],
        categories: { primary: K1, others: [K2] },
        goodreads: null,
      },
    });
  });

  it('reads the Goodreads rating as typed there (4.27, 48,210), both or neither', () => {
    const rated = workFromForm({ ...workToForm(work), goodreadsRating: '4.27', goodreadsCount: '48,210' });
    expect(rated.ok && rated.data.goodreads).toEqual({ rating: 427, count: 48_210 });
    expect(workToForm({ ...work, goodreads: { rating: 380, count: 12 } })).toMatchObject({
      goodreadsRating: '3.80',
      goodreadsCount: '12',
    });
    const whole = workFromForm({ ...workToForm(work), goodreadsRating: '4', goodreadsCount: '7' });
    expect(whole.ok && whole.data.goodreads).toEqual({ rating: 400, count: 7 });
    expect(workFromForm({ ...workToForm(work), goodreadsRating: '4.2', goodreadsCount: '' })).toEqual({
      ok: false,
      errors: { goodreadsCount: 'Enter how many ratings, or clear the rating too' },
    });
    expect(workFromForm({ ...workToForm(work), goodreadsRating: '5.3', goodreadsCount: '10' })).toEqual({
      ok: false,
      errors: { goodreadsRating: 'Enter the rating as Goodreads shows it, from 0 to 5, like 4.27' },
    });
  });

  it('starts a new book with English, shown, and no address (made from the title)', () => {
    const form = workToForm(undefined);
    expect(form).toMatchObject({ title: '', slug: '', originalLanguage: 'en', isActive: true, contributors: [] });
    const result = workFromForm({ ...form, title: 'Mindset' });
    expect(result.ok && result.data).toEqual({
      title: 'Mindset',
      titleUr: null,
      originalLanguage: 'en',
      description: null,
      isActive: true,
      contributors: [],
      categories: null,
      goodreads: null,
    });
  });

  it('says what is wrong next to each field', () => {
    const result = workFromForm({
      ...workToForm(work),
      title: '',
      slug: 'Atomic Habits!',
      contributors: [
        { id: C1, name: 'James Clear', role: 'AUTHOR' },
        { id: C1, name: 'James Clear', role: 'AUTHOR' },
      ],
    });
    expect(!result.ok && result.errors).toEqual({
      title: 'Enter the title',
      slug: 'Use lowercase letters, numbers and hyphens, like atomic-habits',
      contributors: 'Each person is listed once per role',
    });
  });

  it('drops a secondary category that is also the primary', () => {
    const result = workFromForm({ ...workToForm(work), otherCategories: [K1, K2] });
    expect(result.ok && result.data.categories).toEqual({ primary: K1, others: [K2] });
  });
});

describe('languageOptions', () => {
  it("offers the store's languages by name, and keeps a book's unusual one", () => {
    const options = languageOptions('en');
    expect(options[0]).toEqual({ code: 'en', name: 'English' });
    expect(options).toContainEqual({ code: 'ur', name: 'Urdu' });
    expect(languageOptions('pa-Arab').at(-1)).toEqual({ code: 'pa-Arab', name: 'Punjabi (Arabic)' });
  });
});

describe('after the first review', () => {
  it('ignores a wait typed for "ordered in" once the edition is kept in stock instead', () => {
    const form = { ...editionToForm(edition()), supply: 'STOCKED' as const, etaDays: '2 weeks' };
    expect(editionFromForm(form)).toMatchObject({ ok: true, data: { etaDays: null } });
    expect(editionFromForm({ ...form, supply: 'ON_ORDER' })).toMatchObject({
      ok: false,
      errors: { etaDays: 'Enter a whole number' },
    });
  });

  it('asks for a main category before other categories, instead of dropping them', () => {
    const form = { ...workToForm(undefined), title: 'Mindset', otherCategories: [K2] };
    expect(workFromForm(form)).toEqual({
      ok: false,
      errors: { primaryCategory: 'Choose a main category first' },
    });
  });

  it("puts the API's edition errors on the form's own fields (price, sale price, publisher)", () => {
    expect(
      editionFieldErrors({
        pricePaisa: 'Too high',
        salePricePaisa: 'The sale price must be below the normal price',
        publisherId: 'Publisher not found',
        isbn13: 'Another edition has this ISBN',
      }),
    ).toEqual({
      price: 'Too high',
      salePrice: 'The sale price must be below the normal price',
      publisher: 'Publisher not found',
      isbn13: 'Another edition has this ISBN',
    });
  });

  it('calls stock low only where the stock filter does: kept-in-stock editions', () => {
    expect(editionState(edition({ stockQty: 3, supply: 'ON_ORDER' }))).toEqual({ label: '3 in stock', tone: 'ok' });
    expect(editionState(edition({ stockQty: 3, supply: 'PREORDER' }))).toEqual({ label: '3 in stock', tone: 'ok' });
    expect(editionState(edition({ stockQty: 3, supply: 'STOCKED' }))).toEqual({ label: 'Low: 3 left', tone: 'warn' });
  });
});

describe('categoryLabel', () => {
  const cat = (id: string, name: string, parentId: string | null, isActive = true): AdminCategory => ({
    id,
    parentId,
    path: id,
    name,
    nameUr: null,
    depth: 0,
    isActive,
    slug: id,
    sortOrder: 0,
    workCount: 0,
    totalCount: 0,
  });
  const tree = [cat('a', 'Fiction', null), cat('b', 'Classics', 'a'), cat('c', 'Old', 'b', false)];
  const byId = new Map(tree.map((c) => [c.id, c]));

  it('names a category by its trail, and says when the store hides it', () => {
    expect(categoryLabel(tree[0]!, byId)).toBe('Fiction');
    expect(categoryLabel(tree[1]!, byId)).toBe('Fiction › Classics');
    expect(categoryLabel(tree[2]!, byId)).toBe('Fiction › Classics › Old (hidden)');
  });

  it('says a category is hidden when the one above it is (the store hides everything under it)', () => {
    const under = [cat('x', 'Archive', null, false), cat('y', 'Old', 'x')];
    const ids = new Map(under.map((c) => [c.id, c]));
    expect(categoryLabel(under[1]!, ids)).toBe('Archive › Old (hidden)');
  });

  it('stops at a missing parent or a loop instead of failing', () => {
    expect(categoryLabel(cat('x', 'Orphan', 'gone'), byId)).toBe('Orphan');
    const loop = new Map([
      ['p', cat('p', 'P', 'q')],
      ['q', cat('q', 'Q', 'p')],
    ]);
    expect(categoryLabel(loop.get('p')!, loop)).toBe('Q › P');
  });
});

describe('coverFileProblem', () => {
  it('checks the type and size before uploading, in words staff can act on', () => {
    expect(coverFileProblem({ type: 'image/jpeg', size: 400_000 })).toBeNull();
    expect(coverFileProblem({ type: 'image/webp', size: 5 * 1024 * 1024 })).toBeNull();
    expect(coverFileProblem({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe(
      'Covers can be up to 5 MB. Save it smaller and try again.',
    );
    expect(coverFileProblem({ type: 'image/gif', size: 1000 })).toBe('Choose a JPEG, PNG or WebP image.');
    // Unknown to this system (no WebP type, say): the API reads the type from the file.
    expect(coverFileProblem({ type: '', size: 1000 })).toBeNull();
    // An author's photo, by the same rules.
    expect(coverFileProblem({ type: 'image/jpeg', size: 6_000_000 }, PHOTO_TOO_LARGE)).toBe(
      'Photos can be up to 5 MB. Save it smaller and try again.',
    );
  });
});

describe('cover file types', () => {
  it('sends other names for JPEG and PNG (and unknown types) as bytes, for the API to read; refuses other images', () => {
    expect(coverContentType('image/jpeg')).toBe('image/jpeg');
    expect(coverContentType('image/webp')).toBe('image/webp');
    for (const type of ['image/pjpeg', 'image/jpg', 'image/x-png', '']) {
      expect(coverContentType(type)).toBe('application/octet-stream');
      expect(coverFileProblem({ type, size: 1000 })).toBeNull();
    }
    for (const type of ['image/gif', 'image/svg+xml', 'image/heic', 'application/pdf']) {
      expect(coverFileProblem({ type, size: 1000 })).toBe('Choose a JPEG, PNG or WebP image.');
    }
  });
});

describe('dataCheck (the book editor’s Data check)', () => {
  const work = (over: Partial<AdminWork> = {}): AdminWork => ({
    id: 'w1',
    slug: 'atomic-habits',
    title: 'Atomic Habits',
    titleUr: null,
    originalLanguage: 'en',
    description: 'Small habits.',
    isActive: true,
    goodreads: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    contributors: [{ id: C1, slug: 'james-clear', name: 'James Clear', role: 'AUTHOR' }],
    categories: { primary: { id: K1, path: 'non-fiction', name: 'Non-fiction' }, others: [] },
    editions: [edition({ coverPath: 'covers/a.webp' })],
    ...over,
  });

  it('says all is well with a complete book', () => {
    expect(dataCheck(work()).every((c) => c.ok)).toBe(true);
    expect(dataCheck(work()).map((c) => c.text)).toEqual([
      'Shown on the store',
      'Every edition has an ISBN',
      'Every edition has a cover',
      'Every edition has its weight',
      'Every edition has its pages',
      'Has a description',
    ]);
  });

  it('names what is missing, and the edition it is missing from', () => {
    const checks = dataCheck(
      work({
        description: null,
        categories: { primary: null, others: [] },
        editions: [
          edition({ coverPath: 'covers/a.webp' }),
          edition({ id: 'e2', format: 'HARDCOVER', isbn13: null, weightGrams: null, pages: null }),
        ],
      }),
    );
    expect(checks.filter((c) => !c.ok).map((c) => c.text)).toEqual([
      'Not on the store: it needs a main category',
      'Hardcover, English has no ISBN',
      'Hardcover, English has no cover (a drawn one shows)',
      'Hardcover, English has no weight: delivery counts it as 500 g',
      'Hardcover, English has no page count',
      'No description',
    ]);
  });

  it('tells apart editions of the same format and language, by publisher, else by place', () => {
    const missing = { isbn13: null, coverPath: 'covers/a.webp' };
    const texts = (editions: AdminEdition[]) =>
      dataCheck(work({ editions }))
        .filter((c) => !c.ok)
        .map((c) => c.text);
    expect(
      texts([
        edition({ ...missing }),
        edition({ ...missing, id: 'e2', publisher: { id: 'p2', name: 'Other Press' } }),
        edition({ id: 'e3', format: 'HARDCOVER', coverPath: 'covers/c.webp' }),
      ]),
    ).toEqual(['Paperback, English (Sample Press) has no ISBN', 'Paperback, English (Other Press) has no ISBN']);
    expect(texts([edition({ ...missing }), edition({ ...missing, id: 'e2' })])).toEqual([
      'Paperback, English (edition 1) has no ISBN',
      'Paperback, English (edition 2) has no ISBN',
    ]);
  });

  it('says why a book is off the store', () => {
    expect(dataCheck(work({ isActive: false }))[0]).toEqual({ ok: false, text: 'Hidden from the store' });
    expect(dataCheck(work({ editions: [edition({ isActive: false })] }))[0]).toEqual({
      ok: false,
      text: 'Not on the store: it needs an edition shown on the store',
    });
  });
});

describe('bulkMessage (what the bulk bar says it did)', () => {
  const r = (over: object = {}) => ({
    changed: 3,
    unchanged: 0,
    missing: 0,
    offStore: 0,
    full: 0,
    noEditions: 0,
    ...over,
  });
  it('says what changed, and what was already so', () => {
    expect(bulkMessage('hide', r())).toBe('3 books hidden from the store.');
    expect(bulkMessage('hide', r({ changed: 1, unchanged: 2 }))).toBe('1 book hidden from the store. 2 already were.');
    expect(bulkMessage('show', r({ unchanged: 1 }))).toBe('3 books shown on the store. 1 already was.');
    expect(bulkMessage('move', r({ unchanged: 1 }), 'History')).toBe(
      '3 books moved to History. 1 already had it as its main category.',
    );
    expect(bulkMessage('add', r({ changed: 1, unchanged: 2 }), 'Poetry')).toBe(
      '1 book added to Poetry. 2 were already in it.',
    );
  });

  it('says which shown books still can’t appear, and books gone meanwhile', () => {
    expect(bulkMessage('show', r({ offStore: 2 }))).toBe(
      '3 books shown on the store. 2 can’t appear on it: no category the store shows, or no edition on sale.',
    );
    expect(bulkMessage('move', r({ offStore: 1 }), 'Archive › Old (hidden)')).toBe(
      '3 books moved to Archive › Old (hidden). 1 can’t appear on the store now: no category the store shows, or no edition on sale.',
    );
    expect(bulkMessage('add', r({ changed: 2, full: 1 }), 'Poetry')).toBe(
      '2 books added to Poetry. 1 already has 20 extra categories, the most a book takes.',
    );
    expect(bulkMessage('hide', r({ changed: 0, unchanged: 0, missing: 1 }))).toBe(
      'No books hidden from the store. 1 book was deleted meanwhile.',
    );
  });

  it('says which books had their stock set', () => {
    expect(bulkMessage('stock', r({ changed: 2, unchanged: 1 }), '5 copies')).toBe(
      '2 books set to 5 copies in stock. 1 already had that many.',
    );
    expect(bulkMessage('stock', r({ changed: 1 }), '0 copies')).toBe('1 book set to 0 copies in stock.');
  });

  it('says which books have no editions yet, rather than that they already had that many', () => {
    expect(bulkMessage('stock', r({ changed: 2, noEditions: 1 }), '5 copies')).toBe(
      '2 books set to 5 copies in stock. 1 has no editions yet.',
    );
    expect(bulkMessage('sale', r({ changed: 1, noEditions: 2 }), '10%')).toBe(
      '1 book put on sale at 10% off. 2 have no editions yet.',
    );
  });

  it('says which books went on sale or came off it', () => {
    expect(bulkMessage('sale', r({ changed: 2, unchanged: 1 }), '15%')).toBe(
      '2 books put on sale at 15% off. 1 already was.',
    );
    expect(bulkMessage('end-sale', r({ changed: 1, unchanged: 2 }))).toBe('1 book taken off sale. 2 weren’t on sale.');
    expect(bulkMessage('end-sale', r({ changed: 2, unchanged: 1 }))).toBe('2 books taken off sale. 1 wasn’t on sale.');
  });
});

describe('bulkStockQuestion (what Set stock asks first)', () => {
  it('says how many copies each edition gets, and warns of books with several editions', () => {
    expect(bulkStockQuestion({ books: 3, several: 0, copies: 5 })).toBe('Set the stock of 3 books to 5 copies?');
    expect(bulkStockQuestion({ books: 3, several: 2, copies: 5 })).toBe(
      'Set the stock of 3 books to 5 copies? 2 of them have more than one edition: each edition gets 5 copies.',
    );
    expect(bulkStockQuestion({ books: 1, several: 1, copies: 1 })).toBe(
      'Set the stock of 1 book to 1 copy? It has more than one edition: each edition gets 1 copy.',
    );
    expect(bulkStockQuestion({ books: 2, several: 1, copies: 0 })).toBe(
      'Set the stock of 2 books to 0 copies? 1 of them has more than one edition: each edition gets 0 copies.',
    );
  });
});
