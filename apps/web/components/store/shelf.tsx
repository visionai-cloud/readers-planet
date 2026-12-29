import type { WorkCard } from '@rp/shared/catalog';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LinkPending } from '@/components/store/link-pending';
import { cn } from '@/lib/utils';
import { BookCard } from './book-card';

const DESKTOP_COLUMNS = 6;

interface ShelfProps {
  id: string;
  title: string;
  titleUr?: string;
  /** A line beside the title on desktop ("What readers ordered most…"). */
  note?: ReactNode;
  /** The full listing ("View all"), when there is one. */
  href?: string;
  books: WorkCard[];
  /** On a band of rose across the page, to set one shelf apart (the home page's Urdu literature). */
  tinted?: boolean;
  /** Never on a first screen (the home page): drawn, with its covers and fonts, only as the reader nears it. */
  belowFold?: boolean;
}

/** A shelf of books (homepage, book page): a swipeable row on phones, a row of six on desktop. Nothing when empty. */
export function Shelf({ id, title, titleUr, note, href, books, tinted = false, belowFold = false }: ShelfProps) {
  if (books.length === 0) return null;
  return (
    <section
      aria-labelledby={id}
      className={cn(tinted ? 'mt-12 bg-soft py-11 lg:mt-20 lg:py-16' : 'pt-12 lg:pt-20', belowFold && 'below-fold')}
    >
      <div className="lg:mx-auto lg:max-w-[1280px] lg:px-8">
        <ShelfHeading id={id} title={title} titleUr={titleUr} note={note} href={href} />
        {/* `relative` keeps the cards' screen-reader text (positioned) inside the scroll box: outside it, that text
            widened the page on phones. */}
        <ul className="relative flex snap-x snap-mandatory scroll-px-4 gap-[18px] overflow-x-auto px-4 pt-2 pb-2 [scrollbar-width:none] lg:grid lg:grid-cols-6 lg:gap-x-[26px] lg:gap-y-8 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
          {books.map((book, i) => (
            <li
              key={book.slug}
              className={cn('w-[156px] shrink-0 snap-start lg:w-auto', i >= DESKTOP_COLUMNS && 'lg:hidden')}
            >
              <BookCard book={book} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A section's title with its Urdu name, a line about it, and the way to the full list. */
export function ShelfHeading({ id, title, titleUr, note, href }: Omit<ShelfProps, 'books' | 'tinted' | 'belowFold'>) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3.5 px-4 pb-3 lg:px-0 lg:pb-6">
      <h2
        id={id}
        className="font-serif text-[29px] leading-[1.1] font-[650] tracking-tight text-balance lg:text-[40px]"
      >
        {title}
      </h2>
      {titleUr && (
        <span lang="ur" dir="rtl" className="font-urdu text-lg leading-[1.7] text-brand lg:text-2xl">
          {titleUr}
        </span>
      )}
      {note && <span className="order-last basis-full text-[15px] text-ink-3 lg:order-none lg:basis-auto">{note}</span>}
      {href && (
        <Link
          href={href}
          className="relative ml-auto inline-flex min-h-11 shrink-0 items-center font-bold underline underline-offset-[5px] hover:decoration-2"
        >
          View all<span className="sr-only"> {title}</span>
          <LinkPending />
        </Link>
      )}
    </div>
  );
}
