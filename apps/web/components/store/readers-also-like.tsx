import type { AlsoLike } from '@rp/shared/catalog';
import Link from 'next/link';
import { AuthorPrint } from '@/components/store/author/author-photo';
import { authorHref } from '@/lib/routes';
import { cn } from '@/lib/utils';

/**
 * "Readers also like" on an author's page (design: m-author.html): the authors their customers bought too, as a row
 * of photographs (initials without one) with names. Nothing until orders make such pairings (two customers or more).
 */
export function ReadersAlsoLike({ authors }: { authors: AlsoLike['authors'] }) {
  if (authors.length === 0) return null;
  return (
    <section aria-labelledby="readers-also-like" className="pt-7 pb-2 lg:mx-auto lg:max-w-[1280px] lg:px-8 lg:pt-14">
      <h2
        id="readers-also-like"
        className="px-4 pb-3 font-serif text-[23px] font-[650] tracking-[-0.018em] lg:px-0 lg:pb-4 lg:text-[32px]"
      >
        Readers also like
      </h2>
      {/* `relative`: nothing positioned inside can widen the page on phones. */}
      <ul className="relative flex snap-x scroll-px-4 gap-5 overflow-x-auto px-4 pt-2 pb-2 [scrollbar-width:none] lg:flex-wrap lg:gap-8 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {authors.map((a, i) => (
          <li key={a.slug} className="w-[96px] shrink-0 snap-start lg:w-[128px]">
            <Link
              href={authorHref(a.slug)}
              className="flex flex-col items-center gap-1.5 text-center text-sm leading-snug font-semibold hover:underline lg:text-base"
            >
              <AuthorPrint
                name={a.name}
                photoPath={a.photoPath}
                sizes="(min-width: 1024px) 116px, 84px"
                className={cn('mb-1.5 [--border:6px]', i % 2 ? 'rotate-[1.2deg]' : '-rotate-[1.2deg]')}
              />
              {a.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
