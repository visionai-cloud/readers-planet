import { normalizeIsbn } from './isbn';

export interface SearchTerm {
  /** Folded with foldUrdu() (Urdu marks removed, Latin lowercased, single spaces), at most 100 characters. */
  text: string;
  /** LIKE/ILIKE pattern matching the text anywhere, with % _ \ escaped. */
  contains: string;
  /** LIKE/ILIKE pattern matching the text at the start. */
  startsWith: string;
  /** ISBN-13 when the text is a valid ISBN-10 or ISBN-13, hyphens and spaces allowed. */
  isbn?: string;
}

// Arabic-keyboard letters and their Urdu equivalents: yeh, alef maksura → farsi yeh; kaf → keheh; heh → heh goal;
// heh goal with hamza → heh goal; alef with hamza above/below → alef; yeh barree with hamza → yeh barree.
const URDU_LETTERS: Record<string, string> = {
  '\u064A': '\u06CC',
  '\u0649': '\u06CC',
  '\u0643': '\u06A9',
  '\u0647': '\u06C1',
  '\u06C2': '\u06C1',
  '\u0623': '\u0627',
  '\u0625': '\u0627',
  '\u06D3': '\u06D2',
};
// Whitespace is this explicit set on both sides (JS \s and Postgres \s disagree on characters like no-break space).
const SPACE = '[\\t\\n\\v\\f\\r \\u00A0]';
const EDGE_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, 'g');
const SPACES = new RegExp(`${SPACE}+`, 'g');
/** Built from the map's keys, so the map and the pattern can't drift apart. */
const ARABIC_LETTERS = new RegExp(`[${Object.keys(URDU_LETTERS).join('')}]`, 'g');
// Tatweel, vowel marks and other combining marks (U+064B–U+065F), superscript alef, Quranic annotation marks.
// eslint-disable-next-line no-misleading-character-class -- deliberately matches lone combining marks to delete them
const URDU_MARKS = /[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g;

/**
 * Folds text so Urdu matches however it was typed: no vowel marks, Urdu letters for Arabic-keyboard ones, one form
 * of yeh with hamza, single spaces, Latin letters lowercased. The database function app.urdu_fold() does exactly the same; a test keeps them
 * in step.
 */
export function foldUrdu(raw: string): string {
  return (
    raw
      .normalize('NFC')
      .replace(ARABIC_LETTERS, (c) => URDU_LETTERS[c] ?? c)
      // Yeh followed by a separate hamza (no single-letter form) is the same letter as ئ: keep it as ئ.
      .replace(/\u06CC\u0654/g, '\u0626')
      .replace(URDU_MARKS, '')
      .replace(EDGE_SPACE, '')
      .replace(SPACES, ' ')
      .toLowerCase()
  );
}

/** What a search box sends, prepared for matching. Pure, so the storefront can use it too. */
export function searchTerm(raw: string): SearchTerm {
  const text = foldUrdu(raw).slice(0, 100);
  const escaped = text.replace(/[\\%_]/g, (c) => '\\' + c);
  const isbn = normalizeIsbn(text);
  return { text, contains: `%${escaped}%`, startsWith: `${escaped}%`, ...(isbn ? { isbn } : {}) };
}

/**
 * The one rule for search text, shared by the API's schema and the storefront: 2–100 characters once trimmed, and at
 * least 2 left after folding (two tatweels or two vowel marks fold to nothing, which would match every book).
 */
export function isSearchText(raw: string): boolean {
  const q = raw.trim();
  return q.length >= 2 && q.length <= 100 && foldUrdu(q).length >= 2;
}
