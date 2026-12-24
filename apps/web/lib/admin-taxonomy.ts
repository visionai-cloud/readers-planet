import { MAX_CATEGORY_LEVELS } from '@rp/shared/catalog';
import {
  directoryQuerySchema,
  peopleQuerySchema,
  type AdminCategory,
  type DirectoryQuery,
  type PeopleQuery,
} from '@rp/shared/catalog-admin';
import type { SearchParams } from './listing';
import { categoryHref } from './routes';

// The admin's screens for categories, people, publishers and suppliers: list addresses, the parent picker, and form
// fields.

export const CATEGORIES_PATH = '/admin/categories';
export const AUTHORS_PATH = '/admin/authors';
export const PUBLISHERS_PATH = '/admin/publishers';
export const SUPPLIERS_PATH = '/admin/suppliers';

/** Where a category can go: the top level, or under any category not inside it and not already at the deepest level. */
export function parentOptions(all: AdminCategory[], editing?: AdminCategory): { value: string; label: string }[] {
  const inside = (c: AdminCategory) => !!editing && (c.id === editing.id || c.path.startsWith(`${editing.path}/`));
  return [
    { value: '', label: 'Top level (no parent)' },
    ...all
      .filter((c) => !inside(c) && c.depth < MAX_CATEGORY_LEVELS - 1)
      .map((c) => ({
        value: c.id,
        label: `${'— '.repeat(c.depth)}${c.name}${c.isActive ? '' : ' (hidden)'}`,
      })),
  ];
}

/** The store address a category will have under `parentId` (blank: the top level), or null without an address part. */
export function categoryAddress(all: AdminCategory[], parentId: string, slug: string): string | null {
  if (!slug) return null;
  const parent = all.find((c) => c.id === parentId);
  return categoryHref(parent ? `${parent.path}/${slug}` : slug);
}

/** The address part a save will have, read as the API reads it: trimmed, lower case; blank keeps `current`. */
export const addressPart = (typed: string, current = '') => typed.trim().toLowerCase() || current;

/** Other spellings, one a line: trimmed, without blanks or repeats. */
export const aliasesFromText = (text: string) => [
  ...new Set(
    text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  ),
];

/** A list's search and page from the address bar; a bad value falls back to none, or page 1. */
export function parseDirectoryQuery(params: SearchParams): DirectoryQuery {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const q = directoryQuerySchema.shape.q.safeParse(one(params.q));
  const page = directoryQuerySchema.shape.page.safeParse(one(params.page));
  return { ...(q.success && q.data ? { q: q.data } : {}), page: page.success ? page.data : 1 };
}

/** The people list's address: its search and page, and whether it shows only those missing a photo or a bio. */
export function parsePeopleQuery(params: SearchParams): PeopleQuery {
  const missing = peopleQuerySchema.shape.missing.safeParse(params.missing);
  return { ...parseDirectoryQuery(params), ...(missing.success && missing.data ? { missing: missing.data } : {}) };
}

function queryString(q: DirectoryQuery & { missing?: PeopleQuery['missing'] }) {
  const params = new URLSearchParams();
  if (q.q) params.set('q', q.q);
  if (q.missing) params.set('missing', q.missing);
  if (q.page > 1) params.set('page', String(q.page));
  const s = params.toString();
  return s ? `?${s}` : '';
}

export const directoryHref = (base: string, q: DirectoryQuery | PeopleQuery) => base + queryString(q);
export const directoryApiPath = (kind: 'contributors' | 'publishers' | 'suppliers', q: DirectoryQuery | PeopleQuery) =>
  `v1/admin/catalog/${kind}/list${queryString(q)}`;

export interface CategoryTreeNode {
  category: AdminCategory;
  children: CategoryTreeNode[];
}

/**
 * The flat list (tree order, as the API gives it) as a tree, for the admin's folding list (design: categories.html).
 * A category whose parent isn't in the list stays at the top, so none goes missing.
 */
export function categoryTree(all: AdminCategory[]): CategoryTreeNode[] {
  const nodes = new Map(all.map((c) => [c.id, { category: c, children: [] as CategoryTreeNode[] }]));
  const roots: CategoryTreeNode[] = [];
  for (const c of all) {
    const parent = c.parentId ? nodes.get(c.parentId) : undefined;
    (parent ? parent.children : roots).push(nodes.get(c.id)!);
  }
  return roots;
}
