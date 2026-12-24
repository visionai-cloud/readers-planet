import type { WorkCard } from '@rp/shared/catalog';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { cn } from '@/lib/utils';
import { BookCard } from './book-card';

const DESKTOP_COLUMNS = 6;

interface ShelfProps {
  id: string;
  title: string;
  titleUr?: string;
  /** A line beside the title on desktop ("What readers ordered most…"). */
  note?: string;
  /** The full listing ("View all"), when there is one. */
  href?: string;
  books: WorkCard[];
}

/** A shelf of books (homepage, book page): a swipeable row on phones, a row of six on desktop. Nothing when empty. */
export function Shelf({ id, title, titleUr, note, href, books }: ShelfProps) {
  if (books.length === 0) return null;
  return (
    <section aria-labelledby={id} className="pt-7 lg:mx-auto lg:max-w-[1280px] lg:px-8 lg:pt-14">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-3 lg:px-0 lg:pb-5">
        <div className="flex min-w-0 items-baseline gap-2.5 lg:flex-wrap lg:gap-x-4 lg:gap-y-1.5">
          <h2 id={id} className="font-serif text-[22px] font-semibold tracking-tight lg:text-[28px]">
            {title}
          </h2>
          {titleUr && (
            <span lang="ur" dir="rtl" className="font-urdu text-base text-ink-3 lg:text-xl">
              {titleUr}
            </span>
          )}
          {note && <span className="hidden text-[15px] text-ink-3 lg:inline">{note}</span>}
        </div>
        {href && (
          <Link
            href={href}
            className="relative inline-flex min-h-11 shrink-0 items-center font-bold underline underline-offset-2 hover:decoration-2 lg:text-[15px] lg:font-semibold"
          >
            View all<span className="sr-only"> {title}</span>
            <LinkPending />
          </Link>
        )}
      </div>
      {/* `relative` keeps the cards' screen-reader text (positioned) inside the scroll box: outside it, that text
          widened the page on phones. */}
      <ul className="relative flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:grid lg:grid-cols-6 lg:gap-x-6 lg:gap-y-8 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {books.map((book, i) => (
          <li
            key={book.slug}
            className={cn('w-[140px] shrink-0 snap-start lg:w-auto', i >= DESKTOP_COLUMNS && 'lg:hidden')}
          >
            <BookCard book={book} />
          </li>
        ))}
      </ul>
    </section>
  );
}
