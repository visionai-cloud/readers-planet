import { describe, expect, it } from 'vitest';
import { headerLinks, isCurrentLink } from './header-links';

const departments = [{ path: 'fiction' }, { path: 'urdu-books' }];

describe('headerLinks', () => {
  it('leads to the newest books, the bestsellers, Urdu books, print on demand and the sale', () => {
    expect(headerLinks(departments, { print: true })).toEqual([
      { label: 'New releases', href: '/books' },
      { label: 'Bestsellers', href: '/books?sort=bestselling' },
      { label: 'Urdu books', href: '/categories/urdu-books' },
      { label: 'Print on demand', href: '/print' },
      { label: 'Sale', href: '/books?sale=true' },
    ]);
  });

  it('leaves out print on demand until it is open', () => {
    expect(headerLinks(departments, { print: false }).map((l) => l.label)).not.toContain('Print on demand');
  });

  it('filters all books by language when there is no Urdu department (staff renamed or removed it)', () => {
    expect(headerLinks([{ path: 'fiction' }], { print: false })).toContainEqual({
      label: 'Urdu books',
      href: '/books?language=ur',
    });
  });
});

describe('isCurrentLink', () => {
  it('marks a section on its own page and the pages inside it', () => {
    expect(isCurrentLink('/categories/urdu-books', '/categories/urdu-books')).toBe(true);
    expect(isCurrentLink('/categories/urdu-books', '/categories/urdu-books/poetry')).toBe(true);
    expect(isCurrentLink('/print', '/print/jobs/12')).toBe(true);
  });

  it('is not fooled by an address that only starts the same', () => {
    expect(isCurrentLink('/categories/urdu-books', '/categories/urdu-books-for-children')).toBe(false);
  });

  it('never marks a sorted or filtered list, nor all books: the path alone can’t tell them apart', () => {
    expect(isCurrentLink('/books?sort=bestselling', '/books')).toBe(false);
    expect(isCurrentLink('/books', '/books')).toBe(false);
    expect(isCurrentLink('/books', '/books/atomic-habits')).toBe(false);
  });
});
