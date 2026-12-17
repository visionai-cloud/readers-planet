import type { AdminCategory } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CategoryEditor } from '@/components/admin/catalog/category-editor';
import { buttonVariants } from '@/components/ui/button';
import { CATEGORIES_PATH } from '@/lib/admin-taxonomy';
import { adminGet } from '@/lib/admin-session';
import { categoryHref } from '@/lib/routes';

type Props = { params: Promise<{ id: string }> };

/** Every category (the editor's parent picker needs them) and this one; 404 when it isn't there. */
const load = cache(async (id: string) => {
  const { categories } = await adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories');
  const category = categories.find((c) => c.id === id);
  if (!category) notFound();
  return { categories, category };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id)).category.name };
}

/** Change a category: its names, place in the tree, address, order and whether the store shows it. */
export default async function EditCategoryPage({ params }: Props) {
  const { categories, category } = await load((await params).id);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={CATEGORIES_PATH} className="text-ink-2 underline-offset-4 hover:underline">
          Categories
        </Link>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-3xl font-bold text-balance break-words">{category.name}</h1>
          <p className="text-ink-2">
            {category.workCount === 1 ? '1 book' : `${category.workCount} books`} listed here
            {category.isActive ? '' : ' · Hidden from the store'}
          </p>
        </div>
        {category.isActive && (
          <a
            href={categoryHref(category.path)}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            View on the store<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
      <CategoryEditor key={category.id} category={category} all={categories} />
    </div>
  );
}
