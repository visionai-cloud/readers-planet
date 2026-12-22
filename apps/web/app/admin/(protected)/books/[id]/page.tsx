import type { AdminCategory, AdminWork } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { Badge } from '@/components/admin/badge';
import { EditionsPanel } from '@/components/admin/books/editions-panel';
import { WorkFormView } from '@/components/admin/books/work-form';
import { buttonVariants } from '@/components/ui/button';
import { dataCheck } from '@/lib/admin-books';
import { adminGet, adminGetById } from '@/lib/admin-session';
import { cn } from '@/lib/utils';
import type { SearchParams } from '@/lib/listing';
import { bookHref } from '@/lib/routes';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> };

/**
 * The book for the editor; the admin's 404 page when the id is unknown. Memoized per request, so the metadata and the
 * page share one call (staffGet is uncached, so Next wouldn't deduplicate it).
 */
const load = cache((id: string) => adminGetById<AdminWork>((id) => `v1/admin/catalog/works/${id}`, id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const work = await load((await params).id);
  return { title: work.title };
}

/** Edit a book: its details, people and categories, then its editions. */
export default async function EditBookPage({ params, searchParams }: Props) {
  const [{ id }, { edition }] = await Promise.all([params, searchParams]);
  const [work, { categories }] = await Promise.all([
    load(id),
    adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories'),
  ]);
  const checks = dataCheck(work);
  const problems = checks.filter((c) => !c.ok).length;
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-2">
        <Link href="/admin/books" className="underline-offset-4 hover:underline">
          Books and editions
        </Link>
        <span aria-hidden> / </span>
        <span aria-current="page">{work.title}</span>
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
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <EditionsPanel work={work} openEdition={typeof edition === 'string' ? edition : undefined} />
          <WorkFormView work={work} categories={categories} />
        </div>
        {/* Design: book-edit.html's Data check: what shoppers see of the book, and what it's missing. */}
        <section
          aria-labelledby="data-check"
          className="order-first flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 xl:sticky xl:top-20 xl:order-none"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="data-check" className="font-sans text-[15px] font-bold">
              Data check
            </h2>
            {problems > 0 && <Badge tone="warn">{problems === 1 ? '1 to fix' : `${problems} to fix`}</Badge>}
          </div>
          <ul className="flex flex-col gap-1.5 text-sm">
            {checks.map((c) => (
              <li key={c.text} className={cn('flex gap-2', c.ok ? 'text-ink-2' : 'font-semibold text-marigold-ink')}>
                <span aria-hidden className="shrink-0">
                  {c.ok ? '✓' : '!'}
                </span>
                {c.text}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
