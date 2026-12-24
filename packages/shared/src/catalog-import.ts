// The catalog import: a CSV file (saved from Excel or Google Sheets) with one edition per row. Read here, in the
// shared package, so the API and the admin agree on columns and messages. Planning and saving are the API's
// (apps/api/src/catalog/import.ts).
import type { BookFormat } from './catalog';
import { LANGUAGE_PATTERN, MAX_LANGUAGE_LENGTH, MAX_PRICE_PAISA, MAX_STOCK } from './catalog-admin';
import { normalizeIsbn } from './isbn';
import { parseRupeesToPaisa } from './money';

/** Rows per file: enough for a shop's list in a few files, small enough to check and save in one request. */
export const MAX_IMPORT_ROWS = 2_000;
/** The CSV text itself (a 2,000-row file with long titles is well under this). */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** The template staff download: the columns in order, and two sample rows to show the format (delete them). */
export const IMPORT_TEMPLATE = [
  'ISBN,Title,Title (Urdu),Author,Language,Format,Publisher,Supplier,Price,Sale price,Stock,Category',
  '9780735211292,Sample book (delete this row),,Sample Author,English,Paperback,Sample Publisher,Sample Publisher,"1,460","1,095",12,non-fiction/self-help',
  ',Sample Urdu book (delete this row),نمونہ,Sample Author; Second Author,Urdu,Hardcover,,Sample Supplier,850,,0,urdu-books/novels',
  '',
].join('\r\n');

/** One edition from the file. `undefined` (sale price) means the cell was blank: leave it as it is. */
export interface ImportRow {
  /** Line in the file, counting the header as 1: what staff see in the spreadsheet. */
  line: number;
  isbn: string | null;
  title: string | null;
  titleUr: string | null;
  /** In order; the first is the one on cards. */
  authors: string[];
  languageCode: string;
  format: BookFormat;
  publisher: string | null;
  /** Where the shop buys it (staff only). A new edition needs one; on an existing edition, blank leaves it as it is. */
  supplier: string | null;
  pricePaisa: number | null;
  /** null: no sale (the cell said 0); undefined: blank, leave as it is. */
  salePricePaisa: number | null | undefined;
  stockQty: number | null;
  /** A category path, like `fiction/classics`. */
  category: string | null;
  errors: string[];
}

/** RFC 4180 CSV: quoted cells may hold commas, quotes ("") and line breaks. A leading byte-order mark is dropped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/u, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

type Column =
  | 'isbn'
  | 'title'
  | 'titleUr'
  | 'author'
  | 'language'
  | 'format'
  | 'publisher'
  | 'supplier'
  | 'price'
  | 'sale'
  | 'stock'
  | 'category';

/** Column names as staff may write them, after lowercasing and squashing spaces, dashes and brackets to `_`. */
const COLUMNS: Record<string, Column> = {
  isbn: 'isbn',
  isbn13: 'isbn',
  isbn_13: 'isbn',
  title: 'title',
  name: 'title',
  book: 'title',
  title_urdu: 'titleUr',
  title_ur: 'titleUr',
  urdu_title: 'titleUr',
  author: 'author',
  authors: 'author',
  language: 'language',
  lang: 'language',
  format: 'format',
  binding: 'format',
  publisher: 'publisher',
  supplier: 'supplier',
  supplier_name: 'supplier',
  vendor: 'supplier',
  distributor: 'supplier',
  price: 'price',
  price_rs: 'price',
  mrp: 'price',
  sale_price: 'sale',
  sale: 'sale',
  sale_price_rs: 'sale',
  stock: 'stock',
  qty: 'stock',
  quantity: 'stock',
  category: 'category',
  category_path: 'category',
};
const columnKey = (header: string) =>
  header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

const LANGUAGES: Record<string, string> = {
  english: 'en',
  urdu: 'ur',
  arabic: 'ar',
  persian: 'fa',
  farsi: 'fa',
  punjabi: 'pa',
  sindhi: 'sd',
  pashto: 'ps',
  hindi: 'hi',
};
const isLanguageCode = (s: string) => s.length <= MAX_LANGUAGE_LENGTH && LANGUAGE_PATTERN.test(s);
const FORMATS: Record<string, BookFormat> = {
  paperback: 'PAPERBACK',
  hardcover: 'HARDCOVER',
  hardback: 'HARDCOVER',
  board_book: 'BOARD_BOOK',
  spiral: 'SPIRAL',
  spiral_bound: 'SPIRAL',
  box_set: 'BOX_SET',
  other: 'OTHER',
};
/** A lookup that ignores what every object inherits (`constructor`, `__proto__`…). */
const own = <T>(table: Record<string, T>, k: string): T | undefined => (Object.hasOwn(table, k) ? table[k] : undefined);
/** Any letter of the Arabic script, which Urdu is written in. */
const URDU_LETTER = /\p{Script=Arabic}/u;
const CATEGORY_PATH = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/**
 * The file's rows, each with its own problems in words staff can act on, or the problems with the file as a whole.
 * Blank lines are skipped. Columns that aren't ours are ignored.
 */
export function readImport(text: string): { rows: ImportRow[]; problems: string[] } {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], problems: ['The file is empty.'] };
  const columns = table[0]!.map((h) => own(COLUMNS, columnKey(h)));
  if (!columns.includes('title') && !columns.includes('isbn')) {
    return {
      rows: [],
      problems: ['The first row must name the columns, with at least Title or ISBN. Start from the template.'],
    };
  }
  const lines = table
    .map((cells, i) => ({ cells, line: i + 1 }))
    .slice(1)
    .filter(({ cells }) => cells.some((c) => c.trim()));
  if (lines.length === 0) return { rows: [], problems: ['The file has no books below its first row.'] };
  if (lines.length > MAX_IMPORT_ROWS) {
    return {
      rows: [],
      problems: [`A file can have up to ${MAX_IMPORT_ROWS.toLocaleString('en')} books. Split it into smaller files.`],
    };
  }

  const isbnLines = new Map<string, number>();
  const rows = lines.map(({ cells, line }) => {
    const get = (col: Column) => {
      const i = columns.indexOf(col);
      return i < 0 ? '' : (cells[i] ?? '').trim();
    };
    const errors: string[] = [];

    const rawIsbn = get('isbn');
    let isbn: string | null = null;
    if (rawIsbn) {
      isbn = normalizeIsbn(rawIsbn);
      if (!isbn) errors.push('ISBN: not a valid ISBN-10 or ISBN-13');
      else if (isbnLines.has(isbn)) errors.push(`ISBN: also on line ${isbnLines.get(isbn)} of this file`);
      else isbnLines.set(isbn, line);
    }
    const title = get('title') || null;
    if (!isbn && !title && !rawIsbn) errors.push('Needs a title or an ISBN');
    // The editor's own lengths, so a book saved here can be saved again there.
    if (title && title.length > 300) errors.push('Title: up to 300 characters');
    const titleUr = get('titleUr') || null;
    if (titleUr && titleUr.length > 300) errors.push('Title (Urdu): up to 300 characters');
    // Excel's plain "CSV" turns Urdu into question marks, which read as valid text.
    else if (titleUr && !URDU_LETTER.test(titleUr)) {
      errors.push('Title (Urdu): no Urdu letters. If they show as ?, save the file as “CSV UTF-8” and choose it again');
    }
    const authors = get('author')
      .split(';')
      .map((a) => a.trim())
      .filter(Boolean);
    if (authors.some((a) => a.length > 200)) errors.push('Author: each name up to 200 characters');
    const publisher = get('publisher') || null;
    if (publisher && publisher.length > 200) errors.push('Publisher: up to 200 characters');
    const supplier = get('supplier') || null;
    if (supplier && supplier.length > 200) errors.push('Supplier: up to 200 characters');

    const rawLanguage = get('language');
    const languageCode = rawLanguage
      ? (own(LANGUAGES, rawLanguage.toLowerCase()) ?? (isLanguageCode(rawLanguage) ? rawLanguage : null))
      : 'en';
    if (!languageCode) errors.push('Language: use a name like English or Urdu, or a code like en');

    const rawFormat = get('format');
    const format = rawFormat ? own(FORMATS, columnKey(rawFormat)) : 'PAPERBACK';
    if (!format) errors.push('Format: use Paperback, Hardcover, Board book, Spiral-bound, Box set or Other');

    const rawPrice = get('price');
    const pricePaisa = rawPrice ? parseRupeesToPaisa(rawPrice) : null;
    if (rawPrice && pricePaisa == null) errors.push('Price: enter rupees, like 1,095');
    else if (pricePaisa != null && pricePaisa > MAX_PRICE_PAISA) errors.push('Price: up to Rs 1,000,000');

    const rawSale = get('sale');
    let salePricePaisa: number | null | undefined;
    if (rawSale) {
      const sale = parseRupeesToPaisa(rawSale);
      if (sale == null) errors.push('Sale price: enter rupees, like 1,095, or 0 for no sale');
      else if (sale > MAX_PRICE_PAISA) errors.push('Sale price: up to Rs 1,000,000');
      else salePricePaisa = sale === 0 ? null : sale;
    }

    const rawStock = get('stock');
    const stockQty = /^\d{1,7}$/.test(rawStock) ? Number(rawStock) : null;
    if (rawStock && stockQty == null) errors.push('Stock: enter a whole number of copies');
    else if (stockQty != null && stockQty > MAX_STOCK) errors.push('Stock: up to 1,000,000 copies');

    const category = get('category') || null;
    if (category && !CATEGORY_PATH.test(category)) errors.push('Category: use its path, like fiction/classics');

    return {
      line,
      isbn,
      title,
      titleUr,
      authors,
      languageCode: languageCode ?? 'en',
      format: format ?? 'PAPERBACK',
      publisher,
      supplier,
      pricePaisa,
      salePricePaisa,
      stockQty,
      category,
      errors,
    } satisfies ImportRow;
  });
  return { rows, problems: [] };
}

/** What the import does with a row: a new book, a new edition of a book, an update, nothing, or nothing (an error). */
export type ImportAction = 'book' | 'edition' | 'update' | 'unchanged' | 'error';

export interface ImportResultRow {
  line: number;
  action: ImportAction;
  title: string | null;
  isbn: string | null;
  /** What will change (updates), what is new (people, publishers, suppliers), notes, or what is wrong. */
  messages: string[];
}

/** POST /api/v1/admin/catalog/import: the check (or the result, once applied) of a file. */
export interface ImportReport {
  /** True once saved. A file with errors is never saved. */
  applied: boolean;
  /** Problems with the file as a whole (no rows are read then). */
  problems: string[];
  counts: Record<ImportAction, number>;
  rows: ImportResultRow[];
}
