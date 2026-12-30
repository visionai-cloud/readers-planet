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
