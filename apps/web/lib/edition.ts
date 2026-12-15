import type { BookFormat } from '@rp/shared/catalog';

const FORMATS: Record<BookFormat, string | null> = {
  PAPERBACK: 'Paperback',
  HARDCOVER: 'Hardcover',
  BOARD_BOOK: 'Board book',
  SPIRAL: 'Spiral-bound',
  BOX_SET: 'Box set',
  OTHER: null,
};

const languages = new Intl.DisplayNames('en', { type: 'language' });

/** "Urdu" for `ur`. The stored code is not validated, and Intl throws on a malformed tag: show the code instead. */
export function languageName(code: string): string {
  try {
    return languages.of(code) ?? code;
  } catch {
    return code;
  }
}

/** A format's name, for filters ("Other" for unspecified). */
export const formatLabel = (format: BookFormat) => FORMATS[format] ?? 'Other';

/** "Paperback, English": the edition line on book cards. */
export function editionLabel(format: BookFormat, languageCode: string): string {
  return [FORMATS[format], languageName(languageCode)].filter(Boolean).join(', ');
}
