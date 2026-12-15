import { describe, expect, it } from 'vitest';
import { buildTree, isWithin, subtreeIds, type VisibleCategory } from '../src/catalog/categories';

const c = (id: string, path: string, parentId: string | null): VisibleCategory => ({
  id,
  path,
  parentId,
  name: path,
  nameUr: null,
  sortOrder: 0,
});

describe('isWithin', () => {
  it('matches the category itself and anything under it, by whole path segments', () => {
    expect(isWithin('fiction', 'fiction')).toBe(true);
    expect(isWithin('fiction/classics', 'fiction')).toBe(true);
    expect(isWithin('fiction-and-poetry', 'fiction')).toBe(false);
    expect(isWithin('fiction', 'fiction/classics')).toBe(false);
  });
});

describe('buildTree and subtreeIds', () => {
  const visible = [
    c('1', 'fiction', null),
    c('2', 'fiction/classics', '1'),
    c('3', 'fiction/classics/russian', '2'),
    c('4', 'urdu', null),
  ];

  it('nests categories under their parents, keeping input order, with counts (0 when missing)', () => {
    const tree = buildTree(
      visible,
      new Map([
        ['1', 5],
        ['2', 3],
      ]),
    );
    expect(tree.map((n) => [n.path, n.workCount])).toEqual([
      ['fiction', 5],
      ['urdu', 0],
    ]);
    expect(tree[0]!.children[0]!.children[0]!.path).toBe('fiction/classics/russian');
  });

  it('collects a category and all its descendants', () => {
    expect(subtreeIds(visible, 'fiction/classics')).toEqual(['2', '3']);
    expect(subtreeIds(visible, 'urdu')).toEqual(['4']);
  });
});
