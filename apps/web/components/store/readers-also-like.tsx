import type { AlsoLike } from '@rp/shared/catalog';
import Link from 'next/link';
import { AuthorAvatar } from '@/components/store/author-avatar';
import { authorHref } from '@/lib/routes';

/**
 * "Readers also like" on an author's page (design: m-author.html): the authors their customers bought too, as a row
 * of photos (initials without one) with names. Nothing until orders make such pairings (two customers or more).
 */
export function ReadersAlsoLike({ authors }: { authors: AlsoLike['authors'] }) {
  if (authors.length === 0) return null;
  return (
    <section aria-labelledby="readers-also-like" className="pt-7 pb-2 lg:mx-auto lg:max-w-[1280px] lg:px-8 lg:pt-14">
      <h2
        id="readers-also-like"
        className="px-4 pb-3 font-serif text-[22px] font-semibold tracking-tight lg:px-0 lg:pb-5 lg:text-[28px]"
      >
        Readers also like
      </h2>
      {/* `relative`: nothing positioned inside can widen the page on phones. */}
      <ul className="relative flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:flex-wrap lg:gap-6 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {authors.map((a) => (
          <li key={a.slug} className="w-[84px] shrink-0 snap-start lg:w-[112px]">
            <Link
              href={authorHref(a.slug)}
              className="flex flex-col items-center gap-1.5 text-center text-[13px] leading-snug font-bold hover:underline lg:text-sm"
            >
              <AuthorAvatar
                name={a.name}
                slug={a.slug}
                photoPath={a.photoPath}
                sizes="(min-width: 1024px) 80px, 64px"
                className="size-16 text-lg lg:size-20 lg:text-xl"
              />
              {a.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
