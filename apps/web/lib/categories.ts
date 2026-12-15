import type { CategoryNode } from '@rp/shared/catalog';

/** The category tree for menus: categories without a visible book are left out, so no menu leads to an empty page. */
export function browsableCategories(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.filter((c) => c.workCount > 0).map((c) => ({ ...c, children: browsableCategories(c.children) }));
}
