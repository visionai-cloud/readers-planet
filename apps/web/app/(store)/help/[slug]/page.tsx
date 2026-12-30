import { helpPageOf } from '@rp/shared/content';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Guide } from '@/components/store/guide/guide';
import { HelpBody } from '@/components/store/help-body';
import { getHelpPage, getStoreContent, orNotFound } from '@/lib/api';
import { helpHref } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };

const updated = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/** A page the store has a place for, or the 404 page (any other address, however long, never reaches the API). */
async function load(params: Props['params']) {
  const { slug } = await params;
  if (!helpPageOf(slug)) notFound();
  return orNotFound(getHelpPage(slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load(params);
  return { title: page.title, alternates: { canonical: new URL(helpHref(page.slug), siteUrl()).toString() } };
}

/**
 * A help or policy page staff wrote and published in the admin, in the reader’s guide with the others.
 */
export default async function HelpPage({ params }: Props) {
  const [page, content] = await Promise.all([load(params), getStoreContent()]);
  return (
    <Guide
      title={page.title}
      path={helpHref(page.slug)}
      intro={<p className="mt-2.5 text-ink-3">Last updated {updated.format(new Date(page.updatedAt))}</p>}
      content={content}
    >
      <HelpBody body={page.body} look="guide" />
    </Guide>
  );
}
