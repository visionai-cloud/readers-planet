import type { AdminCategory, AdminWork } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { EditionsPanel } from '@/components/admin/books/editions-panel';
import { WorkFormView } from '@/components/admin/books/work-form';
import { buttonVariants } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { adminGet } from '@/lib/admin-session';
import { bookHref } from '@/lib/routes';

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The book for the editor; the admin's 404 page when the id is unknown. Memoized per request, so the metadata and the
 * page share one call (staffGet is uncached, so Next wouldn't deduplicate it).
 */
const load = cache(async (id: string) => {
  if (!UUID.test(id)) notFound();
  try {
    return await adminGet<AdminWork>(`v1/admin/catalog/works/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const work = await load((await params).id);
  return { title: work.title };
}

/** Edit a book: its details, people and categories, then its editions. */
export default async function EditBookPage({ params }: Props) {
  const { id } = await params;
  const [work, { categories }] = await Promise.all([
    load(id),
    adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories'),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/admin/books" className="text-ink-2 underline-offset-4 hover:underline">
          Books and editions
        </Link>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-3xl font-bold text-balance break-words">{work.title}</h1>
          <p className="text-ink-2">
            {work.editions.length === 1 ? '1 edition' : `${work.editions.length} editions`}
            {work.isActive ? '' : ' · Hidden from the store'}
          </p>
        </div>
        {work.isActive && (
          <a
            href={bookHref(work.slug)}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            View on the store<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
      <EditionsPanel work={work} />
      <WorkFormView work={work} categories={categories} />
    </div>
  );
}
