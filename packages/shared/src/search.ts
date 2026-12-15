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
// Tatweel, vowel marks and other combining marks (U+064B–U+065F), superscript alef, Quranic annotation marks.
// eslint-disable-next-line no-misleading-character-class -- deliberately matches lone combining marks to delete them
const URDU_MARKS = /[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g;

/**
 * Folds text so Urdu matches however it was typed: no vowel marks, Urdu letters for Arabic-keyboard ones, single
 * spaces, Latin letters lowercased. The database function app.urdu_fold() does exactly the same; a test keeps them
 * in step.
 */
export function foldUrdu(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u064A\u0649\u0643\u0647\u06C2\u0623\u0625\u06D3]/g, (c) => URDU_LETTERS[c]!)
    .replace(URDU_MARKS, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** What a search box sends, prepared for matching. Pure, so the storefront can use it too. */
export function searchTerm(raw: string): SearchTerm {
  const text = foldUrdu(raw).slice(0, 100);
  const escaped = text.replace(/[\\%_]/g, (c) => '\\' + c);
  const isbn = normalizeIsbn(text);
  return { text, contains: `%${escaped}%`, startsWith: `${escaped}%`, ...(isbn ? { isbn } : {}) };
}
