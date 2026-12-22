import { foldUrdu } from '@rp/shared';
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

/** The department a store path is in (`/categories/fiction/classics` → `fiction`), or null. */
const departmentOf = (pathname: string | null | undefined) =>
  /^\/categories\/([^/?#]+)/.exec(pathname ?? '')?.[1] ?? null;

/**
 * The desktop nav row's departments, in the order staff set: one row, never wrapping (design: SiteHeader.dc.html).
 * The department the shopper is in (`pathname`) is always in it, with its underline: past the sixth it takes the
 * sixth's place, and on narrow screens it takes the fourth's.
 */
export function navRow(nodes: Pick<CategoryNode, 'name' | 'path'>[], pathname?: string | null) {
  const here = departmentOf(pathname);
  const at = nodes.findIndex((c) => encodeURIComponent(c.path) === here || c.path === here);
  const row = nodes.slice(0, NAV_DEPARTMENTS);
  if (at >= NAV_DEPARTMENTS) row[NAV_DEPARTMENTS - 1] = nodes[at]!;
  const shownAt = Math.min(at, NAV_DEPARTMENTS - 1);
  return row.map((c, i) => ({
    label: c.name,
    path: c.path,
    wideOnly:
      at >= NAV_DEPARTMENTS_NARROW ? i !== shownAt && i >= NAV_DEPARTMENTS_NARROW - 1 : i >= NAV_DEPARTMENTS_NARROW,
  }));
}

const count = new Intl.NumberFormat('en');

/** `1 book`, `1,234 books`. */
export const bookCount = (n: number) => `${count.format(n)} ${n === 1 ? 'book' : 'books'}`;

/**
 * Categories whose name (or Urdu name) has a word starting with `q`, or contains it: All categories' Find a category
 * (design: AllCategories.dc.html). Each with the names above it. Word starts first, then by depth; at most `limit`.
 */
export function findCategories(
  nodes: CategoryNode[],
  q: string,
  limit = 8,
): { name: string; path: string; trail: string[] }[] {
  const term = q.trim().toLowerCase();
  if (term.length < 2) return [];
  const folded = foldUrdu(term);
  const found: { name: string; path: string; trail: string[]; rank: number }[] = [];
  const walk = (list: CategoryNode[], trail: string[]) => {
    for (const c of list) {
      const name = c.name.toLowerCase();
      const ur = c.nameUr ? foldUrdu(c.nameUr) : '';
      const starts = name.split(/[\s,()-]+/).some((w) => w.startsWith(term)) || (!!ur && ur.startsWith(folded));
      if (starts || name.includes(term) || (!!ur && !!folded && ur.includes(folded))) {
        found.push({ name: c.name, path: c.path, trail, rank: (starts ? 0 : 10) + trail.length });
      }
      walk(c.children, [...trail, c.name]);
    }
  };
  walk(nodes, []);
  return found
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ rank: _, ...c }) => c);
}
