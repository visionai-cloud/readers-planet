import type { AdminCategory } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CategoryEditor } from '@/components/admin/catalog/category-editor';
import type { CategoryNode } from '@rp/shared/catalog';
import { ChevronRightIcon } from 'lucide-react';
import { CategoryFinder } from '@/components/store/category-finder';
import { CATEGORIES_PATH, categoryTree, type CategoryTreeNode } from '@/lib/admin-taxonomy';
import { adminGet } from '@/lib/admin-session';
import { categoryHref } from '@/lib/routes';

export const metadata: Metadata = { title: 'Categories' };

/** The category tree as the store's menus show it, with each one's books, and a form to add one. */
export default async function CategoriesPage() {
  const { categories } = await adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories');
  const tree = categoryTree(categories);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold text-balance">Categories</h1>
        <p className="text-ink-2">
          The store’s menus and category pages, in this order. Books are put in categories from each book’s editor.
        </p>
      </div>

      {categories.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-5 font-semibold">
          No categories yet. Add the first one.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <CategoryFinder
            categories={toNodes(tree)}
            hrefs={Object.fromEntries(categories.map((c) => [c.path, `${CATEGORIES_PATH}/${c.id}`]))}
          />
          {/* Departments folded shut, each opening onto its own (design: categories.html). */}
          <ul className="flex flex-col rounded-xl border border-line bg-surface" aria-label="Categories">
            {tree.map((node) => (
              <CategoryRow key={node.category.id} node={node} />
            ))}
          </ul>
        </div>
      )}

      <CategoryEditor all={categories} />
    </div>
  );
}

const books = (n: number) => (n === 1 ? '1 book' : `${n} books`);

/** The tree as the finder's nodes. */
const toNodes = (nodes: CategoryTreeNode[]): CategoryNode[] =>
  nodes.map(({ category: c, children }) => ({
    path: c.path,
    name: c.name,
    nameUr: c.nameUr,
    workCount: c.totalCount,
    children: toNodes(children),
  }));

/** One category: its name (to its editor), address and books in it and below; its own folds open onto those under it. */
function CategoryRow({ node }: { node: CategoryTreeNode }) {
  const { category: c, children } = node;
  const name = (
    <>
      {c.name}
      {c.nameUr && (
        <span lang="ur" dir="rtl" className="ml-3 font-urdu font-normal text-ink-2">
          {c.nameUr}
        </span>
      )}
    </>
  );
  const details = (
    <>
      <span className="text-sm break-all text-ink-3">{categoryHref(c.path)}</span>
      <span className="text-sm text-ink-2 tabular-nums">
        {books(c.totalCount)}
        {children.length > 0 && c.workCount > 0 ? ` · ${c.workCount} here` : ''}
        {c.isActive ? '' : ' · Hidden'}
      </span>
    </>
  );
  if (children.length === 0) {
    return (
      <li className="flex flex-col gap-0.5 border-t border-line py-3 pr-4 pl-11 first:border-t-0">
        <Link href={`${CATEGORIES_PATH}/${c.id}`} className="self-start font-semibold break-words hover:underline">
          {name}
        </Link>
        {details}
      </li>
    );
  }
  // The row folds open; its editor is its own link beside it (a link inside the toggle would be two controls in one).
  return (
    <li className="relative border-t border-line first:border-t-0">
      <details className="group/cat">
        <summary className="flex cursor-pointer list-none items-start gap-2 py-3 pr-20 pl-4 hover:bg-soft/60 [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-ink-3 transition-transform group-open/cat:rotate-90"
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold break-words">{name}</span>
            {details}
          </span>
        </summary>
        <ul className="ml-6 border-l border-line" aria-label={`Under ${c.name}`}>
          {children.map((child) => (
            <CategoryRow key={child.category.id} node={child} />
          ))}
        </ul>
      </details>
      <Link
        href={`${CATEGORIES_PATH}/${c.id}`}
        className="absolute top-2.5 right-3 inline-flex min-h-9 items-center px-2 text-sm font-semibold underline underline-offset-2"
      >
        Edit<span className="sr-only"> {c.name}</span>
      </Link>
    </li>
  );
}
