import type { CategoryNode } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { allOf, bookCount, browsableCategories, categoryCount, findCategories } from './categories';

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

describe('categoryCount', () => {
  const tree = [
    node('fiction', 30, [node('fiction/classics', 4), node('fiction/fantasy', 12)]),
    node('urdu-books', 20, [node('urdu-books/novels', 15)]),
    node('children', 3),
  ];

  it('counts every category at any depth', () => {
    expect(categoryCount(tree)).toBe(6);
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
