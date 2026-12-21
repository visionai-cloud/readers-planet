import type { CategoryNode } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { allOf, browsableCategories, categoryCount, navRow, popularCategories } from './categories';

const node = (path: string, workCount: number, children: CategoryNode[] = []): CategoryNode => ({
  path,
  name: path,
  nameUr: null,
  workCount,
  children,
});

describe('browsableCategories', () => {
  it('leaves out categories with no books at any depth, keeping the order', () => {
    const tree = [
      node('fiction', 3, [node('fiction/classics', 0), node('fiction/fantasy', 3)]),
      node('islamic', 0, [node('islamic/seerah', 0)]),
      node('children', 1),
    ];
    expect(browsableCategories(tree)).toEqual([node('fiction', 3, [node('fiction/fantasy', 3)]), node('children', 1)]);
  });
});

describe('allOf', () => {
  it('names a whole category in a sentence, keeping proper nouns capitalised', () => {
    expect(allOf('Fiction')).toBe('All fiction');
    expect(allOf('Exam and academic')).toBe('All exam and academic');
    expect(allOf('Urdu books')).toBe('All Urdu books');
    expect(allOf('Islamic')).toBe('All Islamic books');
  });
});

describe('categoryCount and popularCategories', () => {
  const tree = [
    node('fiction', 30, [node('fiction/classics', 4), node('fiction/fantasy', 12)]),
    node('urdu-books', 20, [node('urdu-books/novels', 15)]),
    node('children', 3),
  ];

  it('counts every category at any depth', () => {
    expect(categoryCount(tree)).toBe(6);
  });

  it('gives the top categories, then the subcategories with the most books, up to the limit', () => {
    expect(popularCategories(tree, 5).map((c) => c.path)).toEqual([
      'fiction',
      'urdu-books',
      'children',
      'urdu-books/novels',
      'fiction/fantasy',
    ]);
    expect(popularCategories(tree, 2).map((c) => c.path)).toEqual(['fiction', 'urdu-books']);
  });
});

describe('navRow', () => {
  const depts = ['Fiction', 'Urdu books', 'Non-fiction', 'Islamic', 'Children', 'Young adult', 'Exam', 'Comics'].map(
    (name) => ({ path: name.toLowerCase(), name, nameUr: null, workCount: 1, children: [] }),
  );

  it('takes the first six departments, in the staff’s order; the last two only on wide screens', () => {
    expect(navRow(depts)).toEqual([
      { label: 'Fiction', path: 'fiction', wideOnly: false },
      { label: 'Urdu books', path: 'urdu books', wideOnly: false },
      { label: 'Non-fiction', path: 'non-fiction', wideOnly: false },
      { label: 'Islamic', path: 'islamic', wideOnly: false },
      { label: 'Children', path: 'children', wideOnly: true },
      { label: 'Young adult', path: 'young adult', wideOnly: true },
    ]);
  });

  it('shows every department when there are only a few', () => {
    expect(navRow(depts.slice(0, 3)).map((l) => [l.label, l.wideOnly])).toEqual([
      ['Fiction', false],
      ['Urdu books', false],
      ['Non-fiction', false],
    ]);
  });
});
