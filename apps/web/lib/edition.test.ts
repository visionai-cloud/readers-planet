import { describe, expect, it } from 'vitest';
import { editionLabel } from './edition';

describe('editionLabel', () => {
  it('names the format and the language', () => {
    expect(editionLabel('PAPERBACK', 'en')).toBe('Paperback, English');
    expect(editionLabel('HARDCOVER', 'ur')).toBe('Hardcover, Urdu');
    expect(editionLabel('BOARD_BOOK', 'en')).toBe('Board book, English');
    expect(editionLabel('BOX_SET', 'en')).toBe('Box set, English');
    expect(editionLabel('SPIRAL', 'en')).toBe('Spiral-bound, English');
  });

  it('names languages with a script subtag', () => {
    expect(editionLabel('PAPERBACK', 'pa-Arab')).toBe('Paperback, Punjabi (Arabic)');
  });

  it('leaves out an unspecified format', () => {
    expect(editionLabel('OTHER', 'ur')).toBe('Urdu');
  });
});
