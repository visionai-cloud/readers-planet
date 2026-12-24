import { readImport, type ImportRow } from '@rp/shared/catalog-import';
import { describe, expect, it } from 'vitest';
import { planImport, type Snapshot } from '../src/catalog/import';

const HABITS = '9780735211292';
const OTHER = '9780141036144';

/**
 * A catalog with Atomic Habits (one paperback, English, published and supplied by Sample Press) by James Clear, and a
 * Fiction category.
 */
const snapshot = (): Snapshot => {
  const paperback = {
    id: 'e1',
    workId: 'w1',
    isbn: HABITS,
    format: 'PAPERBACK' as const,
    languageCode: 'en',
    publisher: 'sample press',
    supplier: 'Sample Press',
    pricePaisa: 146_000,
    salePricePaisa: 109_500,
    stockQty: 12,
    isActive: true,
  };
  return {
    editionsByIsbn: new Map([[HABITS, paperback]]),
    works: [
      {
        id: 'w1',
        title: 'atomic habits',
        name: 'Atomic Habits',
        authors: ['c1'],
        isActive: true,
        editions: [paperback],
      },
    ],
    // James Clear, also written J. Clear.
    contributors: new Map([
      ['james clear', 'c1'],
      ['j. clear', 'c1'],
    ]),
    publishers: new Map([['sample press', 'p1']]),
    suppliers: new Map([['sample press', 's1']]),
    categories: new Map([['fiction', 'k1']]),
  };
};
const HEADER = 'isbn,title,author,language,format,publisher,price,sale price,stock,category';
/** Rows naming the catalog's supplier (Sample Press), which a new edition needs; see `withSupplier` for others. */
const rows = (...lines: string[]): ImportRow[] =>
  readImport([HEADER, ...lines].join('\n')).rows.map((r) => ({ ...r, supplier: 'Sample Press' }));
/** Rows with a Supplier column of their own, last. */
const withSupplier = (...lines: string[]): ImportRow[] => readImport([`${HEADER},supplier`, ...lines].join('\n')).rows;
const actions = (plan: ReturnType<typeof planImport>) => plan.rows.map((r) => [r.line, r.action, r.messages]);

describe('planImport', () => {
  it("needs the supplier for a new edition, and leaves an edition's supplier alone when the cell is blank", () => {
    expect(actions(planImport(withSupplier(`${OTHER},Mindset,Carol Dweck,,,,900,,,fiction,`), snapshot()))).toEqual([
      [
        2,
        'error',
        ['Supplier: needed for a new edition (where the shop buys it; the publisher, if you buy from them)'],
      ],
    ]);
    expect(actions(planImport(withSupplier(`${HABITS},,,,,,,,20,,`), snapshot()))).toEqual([
      [2, 'update', ['Stock 12 → 20']],
    ]);
  });

  it("changes an edition's supplier, and makes a new supplier once however many rows name it", () => {
    const plan = planImport(
      withSupplier(
        `${HABITS},,,,,,,,,,Liberty Books`,
        `${OTHER},Mindset,Carol Dweck,,,,900,,,fiction,liberty  BOOKS`,
        `,The Alchemist,Paulo Coelho,,,,800,,,fiction,sample press`,
      ),
      snapshot(),
    );
    expect(actions(plan)).toEqual([
      [2, 'update', ['Supplier Sample Press → Liberty Books', 'New supplier: Liberty Books']],
      [3, 'book', ['New person: Carol Dweck']],
      [4, 'book', ['New person: Paulo Coelho']],
    ]);
    expect(plan.newSuppliers).toEqual(['Liberty Books']);
    expect(plan.updates).toEqual([{ editionId: 'e1', data: { supplier: 'Liberty Books' } }]);
    expect(plan.books.map((b) => b.edition.supplier)).toEqual(['liberty  BOOKS', 'sample press']);
  });

  it('gives an edition without a supplier the one its row names', () => {
    const catalog = snapshot();
    catalog.editionsByIsbn.get(HABITS)!.supplier = null;
    expect(actions(planImport(withSupplier(`${HABITS},,,,,,,,,,Sample Press`), catalog))).toEqual([
      [2, 'update', ['Supplier none → Sample Press']],
    ]);
  });

  it('updates price, sale price and stock of an edition found by ISBN, and leaves blank cells alone', () => {
    const plan = planImport(rows(`${HABITS},,,,,,"1,500",,20,`), snapshot());
    expect(actions(plan)).toEqual([[2, 'update', ['Price Rs 1,460 → Rs 1,500', 'Stock 12 → 20']]]);
    expect(plan.updates).toEqual([{ editionId: 'e1', data: { pricePaisa: 150_000, stockQty: 20 } }]);
  });

  it('says "unchanged" when a known ISBN has nothing new, and 0 ends a sale', () => {
    expect(actions(planImport(rows(`${HABITS},Atomic Habits,,,,,"1,460",,12,`), snapshot()))).toEqual([
      [2, 'unchanged', []],
    ]);
    const plan = planImport(rows(`${HABITS},,,,,,,0,,`), snapshot());
    expect(plan.updates).toEqual([{ editionId: 'e1', data: { salePricePaisa: null } }]);
    expect(actions(plan)).toEqual([[2, 'update', ['Sale price Rs 1,095 → none']]]);
  });

  it('refuses an update that leaves the sale price at or above the price', () => {
    expect(actions(planImport(rows(`${HABITS},,,,,,"1,000",,,`), snapshot()))).toEqual([
      [2, 'error', ['Sale price Rs 1,095 must be below the price Rs 1,000: change both, or 0 to end the sale']],
    ]);
  });

  it('adds a new ISBN as an edition of the book with the same title and author', () => {
    const plan = planImport(
      rows(`${OTHER},  ATOMIC   habits ,James Clear,Urdu,Hardcover,New House,900,,3,`),
      snapshot(),
    );
    expect(actions(plan)).toEqual([[2, 'edition', ['New edition of Atomic Habits', 'New publisher: New House']]]);
    expect(plan.editions).toEqual([
      {
        line: 2,
        work: { id: 'w1' },
        edition: {
          isbn13: OTHER,
          titleAsPrinted: 'ATOMIC   habits',
          titleAsPrintedUr: null,
          languageCode: 'ur',
          format: 'HARDCOVER',
          publisher: 'New House',
          supplier: 'Sample Press',
          pricePaisa: 90_000,
          salePricePaisa: null,
          stockQty: 3,
        },
        isDefault: false,
      },
    ]);
    expect(plan.newPublishers).toEqual(['New House']);
  });

  it('matches an edition without an ISBN by its book, format, language and publisher', () => {
    const plan = planImport(rows(`,Atomic Habits,James Clear,English,Paperback,Sample Press,,,5,`), snapshot());
    expect(actions(plan)).toEqual([[2, 'update', ['Stock 12 → 5']]]);
  });

  it('creates a book for a title and author it doesn’t have, with its people and category', () => {
    const plan = planImport(
      rows(
        `${OTHER},1984,George Orwell; James Clear,English,Paperback,Sample Press,650,,4,fiction`,
        `,1984,George Orwell,Urdu,Paperback,,500,,,fiction`,
      ),
      snapshot(),
    );
    expect(actions(plan)).toEqual([
      [2, 'book', ['New person: George Orwell']],
      [3, 'edition', ['New edition of 1984 (line 2)']],
    ]);
    expect(plan.books).toEqual([
      {
        line: 2,
        work: {
          title: '1984',
          titleUr: null,
          originalLanguage: 'en',
          authors: ['George Orwell', 'James Clear'],
          categoryId: 'k1',
        },
        edition: expect.objectContaining({ isbn13: OTHER, pricePaisa: 65_000, stockQty: 4 }),
      },
    ]);
    expect(plan.editions[0]).toMatchObject({ line: 3, work: { newBook: 0 } });
    expect(plan.newContributors).toEqual(['George Orwell']);
  });

  it('notes a new book without a category (it stays off the store) and ignores a category for a known book', () => {
    expect(actions(planImport(rows(`,New Title,Someone,,,,500,,,`), snapshot()))[0]![2]).toContain(
      'No category: the book stays off the store until it has one',
    );
    expect(
      actions(planImport(rows(`${OTHER},Atomic Habits,James Clear,,Hardcover,,500,,,fiction`), snapshot()))[0],
    ).toEqual([
      2,
      'edition',
      ['New edition of Atomic Habits', 'Category ignored: the book already has its categories'],
    ]);
  });

  it('says what a new book or edition is missing, and refuses an unknown category', () => {
    expect(
      actions(planImport(rows(`${OTHER},,,,,,500,,,`, `,No Price,Someone,,,,,,,`, `,X,Y,,,,500,,,poetry`), snapshot())),
    ).toEqual([
      [2, 'error', ['New ISBN: add the title, so the book can be created']],
      [3, 'error', ['Price: needed for a new edition']],
      [4, 'error', ['Category: there is no category poetry']],
    ]);
  });

  it('refuses the same edition twice without an ISBN, and passes on the reading errors', () => {
    expect(
      actions(
        planImport(
          rows(`,Twice,Someone,,,,500,,,fiction`, `,Twice,Someone,,,,600,,,fiction`, `123,,,,,,,,,`),
          snapshot(),
        ),
      ),
    ).toEqual([
      [2, 'book', ['New person: Someone']],
      [3, 'error', ['Same edition as line 2: give one of them an ISBN, or change its format, language or publisher']],
      [4, 'error', ['ISBN: not a valid ISBN-10 or ISBN-13']],
    ]);
  });

  it('lists a person once, however their name is written in the row', () => {
    const plan = planImport(rows(`,New,Ali Khan; ali  KHAN ; Other,,,,500,,,fiction`), snapshot());
    expect(plan.books[0]!.work.authors).toEqual(['Ali Khan', 'Other']);
  });

  it('refuses a second row for an edition another row already changes', () => {
    expect(
      actions(
        planImport(
          rows(`${HABITS},,,,,,,,5,`, `,Atomic Habits,James Clear,English,Paperback,Sample Press,,,9,`),
          snapshot(),
        ),
      ),
    ).toEqual([
      [2, 'update', ['Stock 12 → 5']],
      [3, 'error', ['Same edition as line 2: keep one of the two rows']],
    ]);
  });

  it('refuses to guess between books with the same title, or editions in the same format, language and publisher', () => {
    const s = snapshot();
    s.works.push({
      id: 'w2',
      title: 'atomic habits',
      name: 'Atomic Habits',
      authors: ['c2'],
      isActive: true,
      editions: [],
    });
    expect(actions(planImport(rows(`,Atomic Habits,,English,Paperback,Sample Press,,,9,`), s))).toEqual([
      [2, 'error', ['Several books are called Atomic Habits: add the author, or the ISBN']],
    ]);
    const twin = { ...s.works[0]!.editions[0]!, id: 'e9', isbn: null };
    s.works[0]!.editions.push(twin);
    expect(actions(planImport(rows(`,Atomic Habits,James Clear,English,Paperback,Sample Press,,,9,`), s))).toEqual([
      [2, 'error', ['Several editions of Atomic Habits match: add the ISBN']],
    ]);
  });

  it('checks a category only where it is used: a new book', () => {
    expect(
      actions(planImport(rows(`${OTHER},Atomic Habits,James Clear,,Hardcover,,500,,,fiction/clasics`), snapshot())),
    ).toEqual([
      [2, 'edition', ['New edition of Atomic Habits', 'Category ignored: the book already has its categories']],
    ]);
  });

  it('decides which new edition becomes a book’s default without asking the database', () => {
    const s = snapshot();
    s.works.push({ id: 'w3', title: 'empty book', name: 'Empty Book', authors: [], isActive: true, editions: [] });
    const plan = planImport(
      rows(
        `,Empty Book,,,Paperback,,500,,,`,
        `,Empty Book,,,Hardcover,,600,,,`,
        `${OTHER},Atomic Habits,James Clear,,Hardcover,,500,,,`,
      ),
      s,
    );
    expect(plan.editions.map((e) => [e.line, e.isDefault])).toEqual([
      [2, true],
      [3, false],
      [4, false],
    ]);
  });

  it('creates people only for a new book: a co-author on an edition row is noted, not left unlinked', () => {
    const plan = planImport(rows(`${OTHER},Atomic Habits,James Clear; New Co-author,,Hardcover,,500,,,`), snapshot());
    expect(actions(plan)).toEqual([
      [
        2,
        'edition',
        [
          'New edition of Atomic Habits',
          'Not on this book: New Co-author (add them in the book editor if they should be)',
        ],
      ],
    ]);
    expect(plan.newContributors).toEqual([]);
  });

  it('matches a book made earlier in the file by any spelling of its author', () => {
    const plan = planImport(
      rows(`,Tiny Changes,James Clear,,Paperback,,500,,,fiction`, `,Tiny Changes,J. Clear,,Hardcover,,600,,,fiction`),
      snapshot(),
    );
    expect(actions(plan).map(([line, action]) => [line, action])).toEqual([
      [2, 'book'],
      [3, 'edition'],
    ]);
  });

  it('refuses to guess between two books of the same title made earlier in the file', () => {
    expect(
      actions(
        planImport(
          rows(`,Poems,A,,,,500,,,fiction`, `,Poems,B,,,,500,,,fiction`, `,Poems,,,Hardcover,,500,,,`),
          snapshot(),
        ),
      ).at(-1),
    ).toEqual([4, 'error', ['Several books are called Poems: add the author, or the ISBN']]);
  });

  it('says when a row changes a book or edition the store hides', () => {
    const s = snapshot();
    s.works[0]!.isActive = false;
    s.works[0]!.editions[0]!.isActive = false;
    expect(
      actions(planImport(rows(`${HABITS},,,,,,,,5,`, `${OTHER},Atomic Habits,James Clear,,Hardcover,,500,,,`), s)),
    ).toEqual([
      [2, 'update', ['Stock 12 → 5', 'This edition is hidden from the store']],
      [3, 'edition', ['New edition of Atomic Habits', 'This book is hidden from the store']],
    ]);
  });

  it('counts each kind of row', () => {
    const plan = planImport(rows(`${HABITS},,,,,,,,20,`, `,New,Someone,,,,500,,,fiction`, `123,,,,,,,,,`), snapshot());
    expect(plan.counts).toEqual({ book: 1, edition: 0, update: 1, unchanged: 0, error: 1 });
  });
});
