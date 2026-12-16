import { IMPORT_TEMPLATE, MAX_IMPORT_BYTES, type ImportReport } from '@rp/shared/catalog-import';

/** The byte-order mark Excel needs to open a CSV as UTF-8 (written as a code, so no tool turns it invisible). */
const BOM = String.fromCharCode(0xfeff);

/** Why a chosen file can't be checked, or null. */
export function importFileProblem(file: { name: string; size: number }): string | null {
  if (!/\.csv$/i.test(file.name)) return 'Choose a CSV file. In Excel: File › Save As › “CSV UTF-8 (Comma delimited)”.';
  if (file.size > MAX_IMPORT_BYTES) return 'This file is over 2 MB. Split it into smaller files.';
  return null;
}

/** A file saved in another encoding (Excel's plain "CSV") reads with replacement characters: Urdu would be lost. */
export function readableText(text: string): string | null {
  return text.includes('�')
    ? 'Some letters in this file can’t be read. Save it again as “CSV UTF-8” and choose it again.'
    : null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "2 new books, 1 update, 3 errors". */
export function importSummary(counts: ImportReport['counts']): string {
  const parts = [
    counts.book && plural(counts.book, 'new book'),
    counts.edition && plural(counts.edition, 'new edition'),
    counts.update && plural(counts.update, 'update'),
    counts.unchanged && `${counts.unchanged} unchanged`,
    counts.error && plural(counts.error, 'error'),
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'No books in this file';
}

/** The template as a download; the byte-order mark makes Excel open it as UTF-8, so Urdu shows. */
export const templateHref = () => `data:text/csv;charset=utf-8,${encodeURIComponent(`${BOM}${IMPORT_TEMPLATE}`)}`;
