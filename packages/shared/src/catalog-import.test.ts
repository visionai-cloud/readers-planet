import { describe, expect, it } from 'vitest';
import { IMPORT_TEMPLATE, MAX_IMPORT_ROWS, parseCsv, readImport } from './catalog-import';

describe('parseCsv', () => {
  it('reads quoted cells, doubled quotes, commas and line breaks inside quotes, and Windows line endings', () => {
    expect(parseCsv('a,b,c\r\n"x, y","say ""hi""","two\nlines"\r\n')).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'two\nlines'],
    ]);
  });

  it("drops Excel's byte-order mark and keeps Urdu text as it is", () => {
    expect(parseCsv(`${String.fromCharCode(0xfeff)}title,title_ur\nPeer-e-Kamil,پیر کامل`)).toEqual([
      ['title', 'title_ur'],
      ['Peer-e-Kamil', 'پیر کامل'],
    ]);
  });

  it('keeps empty cells, and has no row for a final line break', () => {
    expect(parseCsv('a,,c\n,,\n')).toEqual([
      ['a', '', 'c'],
      ['', '', ''],
    ]);
    expect(parseCsv('')).toEqual([]);
  });
});

describe('readImport', () => {
  const csv = (...lines: string[]) => lines.join('\n');

  it('reads the template’s own columns into rows, with line numbers as staff see them in the spreadsheet', () => {
    const { rows, problems } = readImport(
      csv(
        'ISBN,Title,Title (Urdu),Author,Language,Format,Publisher,Supplier,Price,Sale price,Stock,Category',
        '978-0-7352-1129-2,Atomic Habits,,James Clear,English,Paperback,Sample Press,Liberty Books,"Rs 1,460","1,095",12,non-fiction/self-help',
        ',Peer-e-Kamil,پیر کامل,Umera Ahmed; Another Writer,Urdu,hardcover,,,1200,,,',
      ),
    );
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      {
        line: 2,
        isbn: '9780735211292',
        title: 'Atomic Habits',
        titleUr: null,
        authors: ['James Clear'],
        languageCode: 'en',
        format: 'PAPERBACK',
        publisher: 'Sample Press',
        supplier: 'Liberty Books',
        pricePaisa: 146_000,
        salePricePaisa: 109_500,
        stockQty: 12,
        category: 'non-fiction/self-help',
        errors: [],
      },
      {
        line: 3,
        isbn: null,
        title: 'Peer-e-Kamil',
        titleUr: 'پیر کامل',
        authors: ['Umera Ahmed', 'Another Writer'],
        languageCode: 'ur',
        format: 'HARDCOVER',
        publisher: null,
        supplier: null,
        pricePaisa: 120_000,
        salePricePaisa: undefined,
        stockQty: null,
        category: null,
        errors: [],
      },
    ]);
  });

  it('takes the usual other names for columns, and language codes as well as names', () => {
    const { rows } = readImport(
      csv('isbn13,name,authors,lang,binding,qty,mrp', '9780735211292,X,A,ur,Paperback,3,500'),
    );
    expect(rows[0]).toMatchObject({ title: 'X', authors: ['A'], languageCode: 'ur', stockQty: 3, pricePaisa: 50_000 });
  });

  it('reads a blank sale price as "leave it", and 0 as "no sale"', () => {
    const { rows } = readImport(csv('isbn,sale price', '9780735211292,', '9780735211292,0'));
    expect(rows.map((r) => r.salePricePaisa)).toEqual([undefined, null]);
  });

  it('says what is wrong on each row, and still reads the rest', () => {
    const { rows } = readImport(
      csv(
        'isbn,title,language,format,price,sale price,stock,category',
        '123,Bad ISBN,English,Paperback,500,,1,',
        ',,English,Paperback,500,,1,',
        ',Bad values,Klingon,Scroll,about 500,cheap,-2,Fiction/Classics!',
        ',Fine,,,,,,',
      ),
    );
    expect(rows.map((r) => [r.line, r.errors])).toEqual([
      [2, ['ISBN: not a valid ISBN-10 or ISBN-13']],
      [3, ['Needs a title or an ISBN']],
      [
        4,
        [
          'Language: use a name like English or Urdu, or a code like en',
          'Format: use Paperback, Hardcover, Board book, Spiral-bound, Box set or Other',
          'Price: enter rupees, like 1,095',
          'Sale price: enter rupees, like 1,095, or 0 for no sale',
          'Stock: enter a whole number of copies',
          'Category: use its path, like fiction/classics',
        ],
      ],
      [5, []],
    ]);
    // Blank language and format: English, paperback.
    expect(rows[3]).toMatchObject({ languageCode: 'en', format: 'PAPERBACK' });
  });

  it("holds rows to the editor's limits: price, stock and language code", () => {
    const { rows } = readImport(
      ['isbn,language,price,sale price,stock', '9780735211292,ur-Arab-PK,"30,000,000","2,000,000",2000000'].join('\n'),
    );
    expect(rows[0]!.errors).toEqual([
      'Language: use a name like English or Urdu, or a code like en',
      'Price: up to Rs 1,000,000',
      'Sale price: up to Rs 1,000,000',
      'Stock: up to 1,000,000 copies',
    ]);
  });

  it("holds names to the editor's lengths, and ignores look-alike keys such as constructor", () => {
    const long = 'x'.repeat(301);
    const { rows } = readImport(
      [
        'title,title (urdu),author,publisher,supplier,language,format',
        `${long},${'ا'.repeat(301)},${'y'.repeat(201)},${'z'.repeat(201)},${'s'.repeat(201)},constructor,__proto__`,
      ].join('\n'),
    );
    expect(rows[0]!.errors).toEqual([
      'Title: up to 300 characters',
      'Title (Urdu): up to 300 characters',
      'Author: each name up to 200 characters',
      'Publisher: up to 200 characters',
      'Supplier: up to 200 characters',
      'Language: use a name like English or Urdu, or a code like en',
      'Format: use Paperback, Hardcover, Board book, Spiral-bound, Box set or Other',
    ]);
  });

  it('catches Urdu letters lost to "?" (Excel’s plain CSV), not just unreadable bytes', () => {
    const { rows } = readImport(['title,title (urdu)', 'Peer-e-Kamil,?????', 'Raja Gidh,راجہ گدھ'].join('\n'));
    expect(rows.map((r) => r.errors)).toEqual([
      ['Title (Urdu): no Urdu letters. If they show as ?, save the file as “CSV UTF-8” and choose it again'],
      [],
    ]);
  });

  it('flags the same ISBN twice in one file', () => {
    const { rows } = readImport(csv('isbn,price', '9780735211292,500', '0-7352-1129-9,600'));
    expect(rows[1]!.errors).toEqual(['ISBN: also on line 2 of this file']);
  });

  it('skips blank lines, and refuses a file without a title or ISBN column, or with too many rows', () => {
    expect(readImport(csv('isbn,title', ',', '9780735211292,X', '')).rows.map((r) => r.line)).toEqual([3]);
    expect(readImport(csv('name of book,cost', 'X,500')).problems).toEqual([
      'The first row must name the columns, with at least Title or ISBN. Start from the template.',
    ]);
    expect(readImport('').problems).toEqual(['The file is empty.']);
    expect(readImport('isbn,title\n,\n').problems).toEqual(['The file has no books below its first row.']);
    const big = ['title', ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `Book ${i}`)].join('\n');
    expect(readImport(big).problems).toEqual([
      `A file can have up to ${MAX_IMPORT_ROWS.toLocaleString('en')} books. Split it into smaller files.`,
    ]);
  });

  it('takes the supplier under its usual other names', () => {
    for (const header of ['supplier', 'Supplier name', 'vendor', 'Distributor']) {
      expect(readImport(csv(`title,${header}`, 'Mindset,Liberty Books')).rows[0]!.supplier).toBe('Liberty Books');
    }
  });

  it('reads its own template without problems', () => {
    const { rows, problems } = readImport(IMPORT_TEMPLATE);
    expect(problems).toEqual([]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.errors.length === 0)).toBe(true);
    // A new edition needs its supplier, so the template's sample rows show one.
    expect(rows.every((r) => r.supplier)).toBe(true);
  });
});
