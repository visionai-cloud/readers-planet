import type { AdminCategory } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CategoryEditor } from '@/components/admin/catalog/category-editor';
import { CATEGORIES_PATH } from '@/lib/admin-taxonomy';
import { adminGet } from '@/lib/admin-session';
import { categoryHref } from '@/lib/routes';

export const metadata: Metadata = { title: 'Categories' };

/** The category tree as the store's menus show it, with each one's books, and a form to add one. */
export default async function CategoriesPage() {
  const { categories } = await adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories');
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
        <ul className="flex flex-col rounded-xl border border-line bg-surface" aria-label="Categories">
          {categories.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-3 first:border-t-0"
              style={{ paddingInlineStart: `${1 + c.depth * 1.5}rem` }}
            >
              <span className="flex min-w-0 flex-col">
                <Link href={`${CATEGORIES_PATH}/${c.id}`} className="font-semibold break-words hover:underline">
                  {c.name}
                  {c.nameUr && (
                    <span lang="ur" dir="rtl" className="ml-3 font-urdu font-normal text-ink-2">
                      {c.nameUr}
                    </span>
                  )}
                </Link>
                <span className="text-sm break-all text-ink-3">{categoryHref(c.path)}</span>
              </span>
              <span className="text-sm text-ink-2 tabular-nums">
                {c.workCount === 1 ? '1 book' : `${c.workCount} books`}
                {c.isActive ? '' : ' · Hidden'}
              </span>
            </li>
          ))}
        </ul>
      )}

      <CategoryEditor all={categories} />
    </div>
  );
}
