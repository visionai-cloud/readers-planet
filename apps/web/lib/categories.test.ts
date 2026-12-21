import type { CategoryNode } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import {
  allOf,
  bookCount,
  browsableCategories,
  categoryCount,
  findCategories,
  navRow,
  popularCategories,
} from './categories';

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

  it('always shows the department the shopper is in, with its underline, on narrow screens too', () => {
    // Fifth: shown on narrow screens in place of the fourth.
    expect(navRow(depts, '/categories/children/ages-4-7').map((l) => [l.label, l.wideOnly])).toEqual([
      ['Fiction', false],
      ['Urdu books', false],
      ['Non-fiction', false],
      ['Islamic', true],
      ['Children', false],
      ['Young adult', true],
    ]);
    // Past the sixth: it takes the sixth's place.
    expect(navRow(depts, '/categories/comics').map((l) => [l.label, l.wideOnly])).toEqual([
      ['Fiction', false],
      ['Urdu books', false],
      ['Non-fiction', false],
      ['Islamic', true],
      ['Children', true],
      ['Comics', false],
    ]);
    // Within the first four, or not in a category: as usual.
    expect(navRow(depts, '/categories/islamic')).toEqual(navRow(depts));
    expect(navRow(depts, '/books')).toEqual(navRow(depts));
  });

  it('shows every department when there are only a few', () => {
    expect(navRow(depts.slice(0, 3)).map((l) => [l.label, l.wideOnly])).toEqual([
      ['Fiction', false],
      ['Urdu books', false],
      ['Non-fiction', false],
    ]);
  });
});

describe('bookCount', () => {
  it('counts books in words, with thousands grouped', () => {
    expect(bookCount(1)).toBe('1 book');
    expect(bookCount(0)).toBe('0 books');
    expect(bookCount(1234)).toBe('1,234 books');
  });
});

describe('findCategories (All categories’ Find a category)', () => {
  const tree: CategoryNode[] = [
    {
      path: 'fiction',
      name: 'Fiction',
      nameUr: null,
      workCount: 31,
      children: [
        {
          path: 'fiction/pakistani',
          name: 'Pakistani and South Asian',
          nameUr: null,
          workCount: 9,
          children: [
            {
              path: 'fiction/pakistani/partition',
              name: 'Partition fiction',
              nameUr: null,
              workCount: 3,
              children: [],
            },
          ],
        },
      ],
    },
    {
      path: 'urdu',
      name: 'Urdu books',
      nameUr: 'اردو کتب',
      workCount: 22,
      children: [{ path: 'urdu/poetry', name: 'Poetry', nameUr: 'شاعری', workCount: 4, children: [] }],
    },
  ];

  it('finds categories by any word of their name, with the trail above them, names starting with it first', () => {
    expect(findCategories(tree, 'part')).toEqual([
      {
        name: 'Partition fiction',
        path: 'fiction/pakistani/partition',
        trail: ['Fiction', 'Pakistani and South Asian'],
      },
    ]);
    expect(findCategories(tree, 'POET').map((c) => c.path)).toEqual(['urdu/poetry']);
    expect(findCategories(tree, 'fiction').map((c) => c.path)).toEqual(['fiction', 'fiction/pakistani/partition']);
  });

  it('matches Urdu names, and needs two letters', () => {
    expect(findCategories(tree, 'شاعری').map((c) => c.path)).toEqual(['urdu/poetry']);
    expect(findCategories(tree, 'p')).toEqual([]);
    expect(findCategories(tree, '  ')).toEqual([]);
  });
});
