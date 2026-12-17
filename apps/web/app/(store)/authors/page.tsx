import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { getAuthors } from '@/lib/api';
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

/** The letter an author is filed under: A–Z, or # for names that start otherwise. */
const letterOf = (name: string) => {
  const c = name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

/** Every author with a book on the store, by letter, with a jump list (the menu's Authors A–Z). */
export default async function AuthorsPage() {
  const authors = await getAuthors();
  const groups = new Map<string, typeof authors>();
  for (const a of authors) groups.set(letterOf(a.name), [...(groups.get(letterOf(a.name)) ?? []), a]);
  const letters = [...groups.keys()].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)));
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 pt-4 pb-12 lg:px-8 lg:pt-7">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), TRAIL)) }}
      />
      <div className="flex flex-col gap-1.5">
        <Breadcrumbs trail={TRAIL} />
        <h1 className="font-serif text-[30px] leading-[1.15] font-bold lg:text-[40px]">Authors A–Z</h1>
        <p className="text-[15px] text-ink-3">{count.format(authors.length)} authors</p>
      </div>
      <nav aria-label="Jump to letter" className="flex flex-wrap gap-1.5 border-y border-line py-3">
        {letters.map((l) => (
          <a
            key={l}
            href={`#letter-${l === '#' ? 'other' : l}`}
            className="inline-flex size-10 items-center justify-center rounded-lg border border-input bg-surface text-sm font-bold hover:bg-soft"
          >
            {l}
          </a>
        ))}
      </nav>
      {letters.map((l) => (
        <section key={l} id={`letter-${l === '#' ? 'other' : l}`} aria-labelledby={`h-${l}`} className="scroll-mt-4">
          <h2 id={`h-${l}`} className="border-b border-line pb-2 font-serif text-2xl font-semibold">
            {l === '#' ? 'Other' : l}
          </h2>
          <ul className="grid grid-cols-1 gap-x-7 sm:grid-cols-2 lg:grid-cols-3">
            {groups.get(l)!.map((a) => (
              <li key={a.slug}>
                <Link href={authorHref(a.slug)} className="flex min-h-11 items-center gap-2 hover:underline">
                  <span className="min-w-0 flex-1 truncate">
                    {a.name}
                    {a.nameUr && (
                      <span lang="ur" dir="rtl" className="ml-2 font-urdu text-sm text-ink-3">
                        {a.nameUr}
                      </span>
                    )}
                  </span>
                  <span className="text-[13px] text-ink-3 tabular-nums">
                    {count.format(a.workCount)}
                    <span className="sr-only"> {a.workCount === 1 ? 'book' : 'books'}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
