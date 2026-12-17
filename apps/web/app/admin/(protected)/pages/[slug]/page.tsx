import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HelpPageEditor, type StaffHelpPage } from '@/components/admin/content/help-page-editor';
import { adminGet } from '@/lib/admin-session';
import { helpHref } from '@/lib/routes';

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: 'Edit help page' };

export default async function EditHelpPage({ params }: Props) {
  const { slug } = await params;
  const { pages } = await adminGet<{ pages: StaffHelpPage[] }>('v1/admin/pages');
  const page = pages.find((p) => p.slug === slug);
  if (!page) notFound();
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-3">
        <Link href="/admin/pages" className="hover:underline">
          Help pages
        </Link>
      </nav>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-serif text-3xl font-bold">{page.title}</h1>
        {page.isPublished && (
          <a href={helpHref(page.slug)} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            View in the store
          </a>
        )}
      </div>
      <HelpPageEditor key={page.updatedAt ?? 'new'} page={page} />
    </div>
  );
}
