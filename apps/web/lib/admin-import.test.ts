import { IMPORT_TEMPLATE } from '@rp/shared/catalog-import';
import { describe, expect, it } from 'vitest';
import { importFileProblem, importSummary, readableText, templateHref } from './admin-import';

/** The byte-order mark Excel needs to open a CSV as UTF-8 (written as a code, so no tool turns it invisible). */
const BOM = String.fromCharCode(0xfeff);

describe('importFileProblem', () => {
  it('takes a CSV file up to 2 MB, and explains how to make one from Excel', () => {
    expect(importFileProblem({ name: 'books.csv', size: 1000 })).toBeNull();
    expect(importFileProblem({ name: 'BOOKS.CSV', size: 1000 })).toBeNull();
    expect(importFileProblem({ name: 'books.xlsx', size: 1000 })).toBe(
      'Choose a CSV file. In Excel: File › Save As › “CSV UTF-8 (Comma delimited)”.',
    );
    expect(importFileProblem({ name: 'books.csv', size: 3 * 1024 * 1024 })).toBe(
      'This file is over 2 MB. Split it into smaller files.',
    );
  });
});

describe('readableText', () => {
  it('turns away text that wasn’t saved as UTF-8 (Urdu would be garbled)', () => {
    expect(readableText('title\nپیر کامل')).toBeNull();
    expect(readableText('title\nPeer�Kamil')).toBe(
      'Some letters in this file can’t be read. Save it again as “CSV UTF-8” and choose it again.',
    );
  });
});

describe('importSummary', () => {
  it('says what the file will do, leaving out what is zero', () => {
    expect(importSummary({ book: 2, edition: 1, update: 0, unchanged: 5, error: 0 })).toBe(
      '2 new books, 1 new edition, 5 unchanged',
    );
    expect(importSummary({ book: 0, edition: 0, update: 1, unchanged: 0, error: 3 })).toBe('1 update, 3 errors');
    expect(importSummary({ book: 0, edition: 0, update: 0, unchanged: 0, error: 0 })).toBe('No books in this file');
  });
});

describe('templateHref', () => {
  it('is the template as a CSV Excel opens in UTF-8 (with a byte-order mark)', () => {
    const href = templateHref();
    expect(href.startsWith('data:text/csv;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(href.slice('data:text/csv;charset=utf-8,'.length))).toBe(`${BOM}${IMPORT_TEMPLATE}`);
  });
});
