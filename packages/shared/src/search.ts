import { normalizeIsbn } from './isbn';

export interface SearchTerm {
  /** Trimmed, single-spaced, lowercased (Latin letters only change case), at most 100 characters. */
  text: string;
  /** LIKE/ILIKE pattern matching the text anywhere, with % _ \ escaped. */
  contains: string;
  /** LIKE/ILIKE pattern matching the text at the start. */
  startsWith: string;
  /** ISBN-13 when the text is a valid ISBN-10 or ISBN-13, hyphens and spaces allowed. */
  isbn?: string;
}

/** What a search box sends, prepared for matching. Pure, so the storefront can use it too. */
export function searchTerm(raw: string): SearchTerm {
  const text = raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 100);
  const escaped = text.replace(/[\\%_]/g, (c) => '\\' + c);
  const isbn = normalizeIsbn(text);
  return { text, contains: `%${escaped}%`, startsWith: `${escaped}%`, ...(isbn ? { isbn } : {}) };
}
