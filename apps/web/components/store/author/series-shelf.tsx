import { formatPKR } from '@rp/shared';
import type { ContributorProfile } from '@rp/shared/catalog';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { BuySetButton } from '@/components/store/buy-set-button';
import { LinkPending } from '@/components/store/link-pending';
import { StandingBook } from '@/components/store/standing-book';
import { formatLabel, languageName } from '@/lib/edition';
import { bookHref } from '@/lib/routes';

type Series = ContributorProfile['series'][number];

/**
 * A series the author writes in, standing on a shelf in reading order, each book's place on the label under it, with Buy the set
 * (design: Author.dc.html). Phones: the shelf slides sideways.
 */
export function SeriesShelf({ series: s }: { series: Series }) {
  const orderable = s.works.filter((w) => w.edition.availability.canBuy);
  return (
    <section
      style={{ '--columns': s.works.length > 5 ? 6 : 5 } as CSSProperties}
      aria-labelledby={`series-${s.slug}`}
      className="-mx-4 mt-10 bg-soft py-6 lg:mx-0 lg:mt-14 lg:rounded-[28px] lg:px-9 lg:pt-8 lg:pb-9"
    >
      <div className="flex items-center justify-between gap-4 px-4 lg:px-0">
        <h2
          id={`series-${s.slug}`}
          className="font-serif text-[23px] leading-tight font-[650] tracking-[-0.018em] text-balance lg:text-[30px]"
        >
          {s.name} series, in reading order
        </h2>
        {s.works.length > 1 && (
          <BuySetButton
            series={s.name}
            editionIds={orderable.map((w) => w.edition.id)}
            unavailable={s.works.length - orderable.length}
          />
        )}
      </div>
      <ol className="relative mt-4 flex snap-x scroll-px-4 overflow-x-auto px-2 pt-2 pb-1 [--shelf-pad:10px] [scrollbar-width:none] lg:mt-6 lg:grid lg:grid-cols-4 xl:grid-cols-[repeat(var(--columns),minmax(0,1fr))] lg:gap-y-9 lg:overflow-visible lg:px-0 lg:[--shelf-pad:14px] [&::-webkit-scrollbar]:hidden">
        {s.works.map((w) => (
          <li key={w.slug} className="w-[156px] min-w-0 shrink-0 snap-start px-(--shelf-pad) lg:w-auto">
            <Link href={bookHref(w.slug)} className="group relative flex h-full flex-col">
              <div className="on-board relative">
                <StandingBook languageCode={w.languageCode}>
                  <BookCover
                    slug={w.slug}
                    title={w.title}
                    titleUr={w.titleUr}
                    coverPath={w.edition.coverPath}
                    sizes="(min-width: 1024px) 180px, 136px"
                  />
                </StandingBook>
                <span
                  aria-hidden
                  className="absolute bottom-[-9px] left-1/2 z-1 grid h-[31px] w-12 -translate-x-1/2 place-items-center bg-[url('../assets/art/author/plate.webp')] bg-[length:100%_100%] pr-0.5 pb-0.5 font-serif text-lg font-[650] text-brand-strong tabular-nums"
                >
                  {w.position}
                </span>
              </div>
              <span className="mt-5 font-serif text-[17px] leading-snug font-[640] [overflow-wrap:anywhere] group-hover:underline lg:text-lg">
                {w.title}
                {w.titleUr && (
                  <span lang="ur" dir="rtl" className="ml-2 font-urdu text-sm font-medium">
                    {w.titleUr}
                  </span>
                )}
              </span>
              <span className="mt-1 text-sm text-ink-3">{seriesDetail(w)}</span>
              <span className="mt-1 font-bold tabular-nums">{formatPKR(w.price.pricePaisa)}</span>
              <LinkPending />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** `Book 1 · Urdu, paperback · also in English`: its place, the edition shown, and the book's other languages. */
function seriesDetail(w: Series['works'][number]): string {
  const [shown, ...others] = w.languages;
  return [
    `Book ${w.position}`,
    `${languageName(shown ?? w.languageCode)}, ${formatLabel(w.edition.format).toLowerCase()}`,
    others.length ? `also in ${others.map(languageName).join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
