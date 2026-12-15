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

/** "Paperback, English": the edition line on book cards. */
export function editionLabel(format: BookFormat, languageCode: string): string {
  return [FORMATS[format], languages.of(languageCode) ?? languageCode].filter(Boolean).join(', ');
}
