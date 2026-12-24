import type { AdminCategory } from '@rp/shared/catalog-admin';
import { describe, expect, it } from 'vitest';
import {
  addressPart,
  aliasesFromText,
  categoryAddress,
  categoryTree,
  directoryApiPath,
  directoryHref,
  parentOptions,
  parseDirectoryQuery,
  parsePeopleQuery,
} from './admin-taxonomy';

const cat = (id: string, path: string, name: string, over: Partial<AdminCategory> = {}): AdminCategory => ({
  id,
  parentId: null,
  path,
  slug: path.split('/').at(-1)!,
  name,
  nameUr: null,
  depth: path.split('/').length - 1,
  isActive: true,
  sortOrder: 0,
  workCount: 0,
  totalCount: 0,
  ...over,
});
const tree = [
  cat('f', 'fiction', 'Fiction'),
  cat('c', 'fiction/classics', 'Classics', { parentId: 'f' }),
  cat('r', 'fiction/classics/russian', 'Russian', { parentId: 'c' }),
  cat('p', 'poetry', 'Poetry', { isActive: false }),
  cat('d6', 'a/b/c/d/e/f', 'Level 6', { depth: 5 }),
];

describe('parentOptions', () => {
  it('offers the top level and every category with room under it, indented, marking hidden ones', () => {
    expect(parentOptions(tree).map((o) => o.label)).toEqual([
      'Top level (no parent)',
      'Fiction',
      '— Classics',
      '— — Russian',
      'Poetry (hidden)',
    ]);
  });

  it('leaves out the category itself and everything inside it, and categories already 6 levels deep', () => {
    const options = parentOptions(tree, tree[1]);
    expect(options.map((o) => o.value)).toEqual(['', 'f', 'p']);
  });
});

describe('categoryAddress', () => {
  it('shows the address a category will have, from its parent and address part', () => {
    expect(categoryAddress(tree, 'c', 'urdu-classics')).toBe('/categories/fiction/classics/urdu-classics');
    expect(categoryAddress(tree, '', 'kids')).toBe('/categories/kids');
    expect(categoryAddress(tree, '', '')).toBeNull();
  });
});

describe('aliasesFromText', () => {
  it('takes one spelling a line, trimmed, without blanks or repeats', () => {
    expect(aliasesFromText(' J. Clear \n\nJames  Clear\nJ. Clear\n')).toEqual(['J. Clear', 'James  Clear']);
  });
});

describe('directory queries', () => {
  it('read the search and page from the address bar, falling back on bad values', () => {
    expect(parseDirectoryQuery({ q: ' tolstoy ', page: '2' })).toEqual({ q: 'tolstoy', page: 2 });
    expect(parseDirectoryQuery({ q: '', page: 'x' })).toEqual({ page: 1 });
    expect(parseDirectoryQuery({ q: ['a', 'b'] })).toEqual({ page: 1 });
  });

  it('link to a page of the list, and ask the API for it', () => {
    expect(directoryHref('/admin/authors', { q: 'leo t', page: 2 })).toBe('/admin/authors?q=leo+t&page=2');
    expect(directoryHref('/admin/authors', { page: 1 })).toBe('/admin/authors');
    expect(directoryApiPath('contributors', { q: 'leo', page: 1 })).toBe('v1/admin/catalog/contributors/list?q=leo');
  });
});

describe('addressPart', () => {
  it('reads a typed address as the API does: trimmed, lower case, and blank keeps the current one', () => {
    expect(addressPart(' Poetry ', 'poetry')).toBe('poetry');
    expect(addressPart('', 'poetry')).toBe('poetry');
    expect(addressPart('  ')).toBe('');
    expect(addressPart('verse', 'poetry')).toBe('verse');
  });
});

describe('categoryTree (the admin’s folding tree)', () => {
  it('nests the list, in its order, each category with the categories under it', () => {
    const nested = categoryTree(tree);
    expect(nested.map((n) => n.category.id)).toEqual(['f', 'p', 'd6']);
    expect(nested[0]!.children.map((n) => n.category.id)).toEqual(['c']);
    expect(nested[0]!.children[0]!.children.map((n) => [n.category.id, n.children.length])).toEqual([['r', 0]]);
    expect(nested[1]!.children).toEqual([]);
  });

  it('keeps a category whose parent is missing from the list at the top, so none goes missing', () => {
    expect(categoryTree([cat('x', 'gone/x', 'Orphan', { parentId: 'gone' })]).map((n) => n.category.id)).toEqual(['x']);
  });
});

describe("the people list's filter", () => {
  it("keeps people missing a photo or a bio in the address and the API's request", () => {
    expect(parsePeopleQuery({ q: 'tol', missing: 'photo', page: '2' })).toEqual({
      q: 'tol',
      missing: 'photo',
      page: 2,
    });
    expect(parsePeopleQuery({ missing: 'books' })).toEqual({ page: 1 });
    expect(directoryHref('/admin/authors', { missing: 'bio', page: 1 })).toBe('/admin/authors?missing=bio');
    expect(directoryApiPath('contributors', { q: 'a', missing: 'photo', page: 3 })).toBe(
      'v1/admin/catalog/contributors/list?q=a&missing=photo&page=3',
    );
    expect(directoryApiPath('suppliers', { page: 1 })).toBe('v1/admin/catalog/suppliers/list');
  });
});
