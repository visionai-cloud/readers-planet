import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { EditionRow } from '@/lib/book';
import { EditionCards } from './edition-cards';

const row = (n: number, over: Partial<EditionRow> = {}): EditionRow => ({
  id: `e${n}`,
  href: `/books/a?edition=e${n}`,
  current: false,
  label: 'English, paperback',
  titleUr: null,
  publisher: `Publisher ${n}`,
  translator: null,
  year: null,
  price: { pricePaisa: 100_000 + n * 100 },
  availability: { state: 'in_stock', canBuy: true },
  ...over,
});
const html = (rows: EditionRow[]) => renderToStaticMarkup(<EditionCards rows={rows} />);
/** The publishers on show, and those folded away. */
const split = (markup: string) => {
  const [shown = '', folded = ''] = markup.split('<details');
  const names = (s: string) => [...s.matchAll(/Publisher (\d+)/g)].map((m) => Number(m[1]));
  return { shown: names(shown), folded: names(folded) };
};

describe('EditionCards', () => {
  it('shows nothing for a book with one edition', () => {
    expect(html([row(1, { current: true })])).toBe('');
  });

  it('marks the edition on the page, and says who made each one and when', () => {
    const markup = html([
      row(1, { current: true, year: '2018' }),
      row(2, { translator: 'Shahid Hameed', titleUr: 'اٹامک ہیبٹس', label: 'Urdu translation, paperback' }),
    ]);
    expect(markup.match(/aria-current="true"/g)).toHaveLength(1);
    expect(markup).toContain('Publisher 1, 2018');
    expect(markup).toContain('Publisher 2, tr. Shahid Hameed');
    expect(markup).toContain('lang="ur"');
    expect(markup).not.toContain('<details');
  });

  it('folds a long list after four', () => {
    const rows = [1, 2, 3, 4, 5, 6].map((n) => row(n, { current: n === 2 }));
    expect(split(html(rows))).toEqual({ shown: [1, 2, 3, 4], folded: [5, 6] });
    expect(html(rows)).toContain('Show 2 more editions');
  });

  it('never folds away the edition on the page', () => {
    const rows = [1, 2, 3, 4, 5].map((n) => row(n, { current: n === 5 }));
    expect(split(html(rows))).toEqual({ shown: [1, 2, 3, 5], folded: [4] });
    expect(html(rows)).toContain('Show 1 more edition<');
  });
});
