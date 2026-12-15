import type { CategoryNode } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { browsableCategories } from './categories';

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
