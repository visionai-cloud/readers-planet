import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthorFace } from '@/components/store/author/author-photo';
import { LetterShelf } from '@/components/store/author/letter-shelf';
import { LinkPending } from '@/components/store/link-pending';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { getAuthors } from '@/lib/api';
import { byLetter } from '@/lib/author';
import { AUTHORS_HREF, authorHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Authors A–Z',
  description: 'Every author with books at Readers Planet, from A to Z, in English and Urdu.',
};

const TRAIL = [
  { name: 'Home', path: '/' },
  { name: 'Authors A–Z', path: AUTHORS_HREF },
];
const count = new Intl.NumberFormat('en');

/**
 * Every author with a book on the store (the menu's Authors A–Z), as the index at the back of a book: names, dots and a
 * number, under their letter. The letters are an encyclopaedia at the top: its volumes jump to their place.
 */
export default async function AuthorsPage() {
  const authors = await getAuthors();
  const groups = byLetter(authors);
  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-3 pb-14 lg:px-8 lg:pt-6 lg:pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), TRAIL)) }}
      />
      <Breadcrumbs trail={TRAIL} />
      <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1 lg:mt-4">
        <h1 className="font-serif text-[36px] leading-[1.05] font-[650] tracking-[-0.022em] lg:text-[54px]">
          Authors A–Z
        </h1>
        <p className="text-[17px] text-ink-3 lg:text-lg">
          {count.format(authors.length)} {authors.length === 1 ? 'author' : 'authors'}
        </p>
      </div>
      <LetterShelf letters={groups} />
      {groups.map(({ letter, anchor, authors: named }) => (
        <section
          key={letter}
          id={anchor}
          aria-labelledby={`h-${anchor}`}
          className="grid scroll-mt-6 border-line pt-8 not-first-of-type:border-t max-lg:not-first-of-type:mt-7 lg:grid-cols-[104px_minmax(0,1fr)] lg:pt-7 lg:not-first-of-type:mt-7"
        >
          <h2
            id={`h-${anchor}`}
            className="font-serif text-[44px] leading-none font-[650] text-brand lg:text-[64px] lg:leading-[0.9]"
          >
            {letter === '#' ? 'Other' : letter}
          </h2>
          <ul className="grid gap-x-12 max-lg:mt-2 sm:grid-cols-2 xl:grid-cols-3">
            {named.map((a) => (
              <li key={a.slug} className="min-w-0">
                <Link
                  href={authorHref(a.slug)}
                  className="group relative flex min-h-[58px] items-center gap-3 text-[17px] lg:min-h-[54px]"
                >
                  <AuthorFace name={a.name} photoPath={a.photoPath} sizes="42px" className="size-[42px] text-base" />
                  <span className="min-w-0 truncate py-1 font-semibold group-hover:underline group-hover:underline-offset-4">
                    {a.name}
                    {a.nameUr && (
                      <span lang="ur" dir="rtl" className="ml-2.5 font-urdu text-sm font-medium text-brand-ink">
                        {a.nameUr}
                      </span>
                    )}
                  </span>
                  <span
                    aria-hidden
                    className="mt-2 h-0.5 min-w-4 flex-1 bg-[radial-gradient(circle,var(--color-line-strong)_1px,transparent_1.2px)] bg-[length:8px_2px] bg-right bg-repeat-x"
                  />
                  <span className="text-ink-3 tabular-nums">
                    {count.format(a.workCount)}
                    <span className="sr-only"> {a.workCount === 1 ? 'book' : 'books'}</span>
                  </span>
                  <LinkPending />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
