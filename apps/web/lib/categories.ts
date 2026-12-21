import type { CategoryNode } from '@rp/shared/catalog';

/** The category tree for menus: categories without a visible book are left out, so no menu leads to an empty page. */
export function browsableCategories(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.filter((c) => c.workCount > 0).map((c) => ({ ...c, children: browsableCategories(c.children) }));
}

/** Words that keep their capital inside a sentence. */
const PROPER = /^(Urdu|English|Islamic|Quran|Pakistani|Arabic|Persian|Punjabi|Sindhi)\b/;

/** "All fiction", "All Urdu books": the menu row for a whole category. A bare adjective gets "books". */
export function allOf(name: string): string {
  const sentence = PROPER.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  return `All ${sentence}${/^\w+ic$/.test(name) ? ' books' : ''}`;
}

/** How many categories there are, at every depth. */
export const categoryCount = (nodes: CategoryNode[]): number =>
  nodes.reduce((n, c) => n + 1 + categoryCount(c.children), 0);

/** The top categories, then the subcategories with the most books: the homepage's "Browse the shelves". */
export function popularCategories(nodes: CategoryNode[], limit: number): CategoryNode[] {
  const subs = nodes.flatMap((c) => c.children).sort((a, b) => b.workCount - a.workCount);
  return [...nodes, ...subs].slice(0, limit);
}

/** Departments in the desktop nav row; the rest are a click away under Browse categories. */
const NAV_DEPARTMENTS = 6;
/** How many of them fit beside Browse categories, Print on demand and High discounts on a narrow desktop screen. */
const NAV_DEPARTMENTS_NARROW = 4;

/** The desktop nav row's departments, in the order staff set: one row, never wrapping (design: SiteHeader.dc.html). */
export function navRow(nodes: CategoryNode[]) {
  return nodes
    .slice(0, NAV_DEPARTMENTS)
    .map((c, i) => ({ label: c.name, path: c.path, wideOnly: i >= NAV_DEPARTMENTS_NARROW }));
}
