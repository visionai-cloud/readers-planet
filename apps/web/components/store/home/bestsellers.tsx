import { formatPKR } from '@rp/shared';
import type { WorkCard } from '@rp/shared/catalog';
import { ratingLabel } from '@rp/shared/content';
import Link from 'next/link';
import { BookCover } from '@/components/store/book-cover';
import { CardAction } from '@/components/store/card-action';
import { LinkPending } from '@/components/store/link-pending';
import { Shelf, ShelfHeading } from '@/components/store/shelf';
import { StandingBook } from '@/components/store/standing-book';
import { bookHref } from '@/lib/routes';

/** The leader and the four behind it. With fewer books than this there is no contest to show: a plain shelf. */
const RANKED = 5;

const authors = (book: WorkCard) => book.authors.map((a) => a.name).join(', ');

/** Bestsellers on the home page: the book in front, large, and the four behind it. `heading` is a shelf's. */
export function Bestsellers({
  books,
  ...heading
}: {
  id: string;
  title: string;
  note?: string;
  href: string;
  books: WorkCard[];
}) {
  const [first, ...rest] = books.slice(0, RANKED);
  if (!first || rest.length < RANKED - 1) return <Shelf {...heading} books={books} belowFold />;
  const { edition } = first;
  const rating = first.rating && ratingLabel(first.rating);
  return (
    <section aria-labelledby={heading.id} className="below-fold pt-12 lg:mx-auto lg:max-w-[1280px] lg:px-8 lg:pt-20">
      <ShelfHeading {...heading} />
      <ol className="grid gap-6 px-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:grid-rows-4 lg:gap-x-9 lg:gap-y-0 lg:px-0">
        <li className="grid grid-cols-[128px_minmax(0,1fr)] items-center gap-6 rounded-3xl border-[1.5px] border-line-strong/50 p-5 lg:row-span-4 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)] lg:gap-10 lg:rounded-[28px] lg:py-10 lg:pr-9 lg:pl-11">
          <div className="group">
            <Link href={bookHref(first.slug)} tabIndex={-1} aria-hidden className="flex">
              <StandingBook languageCode={edition.languageCode}>
                <BookCover
                  slug={first.slug}
                  title={first.title}
                  titleUr={first.titleUr}
                  author={first.authors[0]?.name}
                  coverPath={edition.coverPath}
                  sizes="(min-width: 1024px) 240px, 128px"
                />
              </StandingBook>
            </Link>
          </div>
          <div className="flex min-w-0 flex-col items-start">
            <Rank n={1} />
            <h3 className="mt-1.5 font-serif text-[22px] leading-[1.1] font-[650] text-balance lg:text-[32px]">
              <Link href={bookHref(first.slug)} className="relative hover:underline">
                {first.title}
                <LinkPending />
              </Link>
            </h3>
            <p className="mt-1.5 text-[15px] text-ink-3">{authors(first)}</p>
            {rating && (
              <p className="mt-1.5 text-sm text-ink-3">
                <span aria-hidden className="mr-1 text-star">
                  ★
                </span>
                {rating.value} on Goodreads
              </p>
            )}
            <Price book={first} className="mt-2.5 text-[21px] lg:mt-3 lg:text-[25px]" />
            <div className="mt-2 lg:mt-3">
              <CardAction editionId={edition.id} title={first.title} state={edition.availability.state} primary />
            </div>
          </div>
        </li>
        {rest.map((book, i) => (
          <li key={book.slug} className="-my-3 border-line last:border-b-0 lg:my-0 lg:border-b">
            <Link
              href={bookHref(book.slug)}
              className="group relative grid h-full grid-cols-[28px_48px_minmax(0,1fr)_auto] items-center gap-3.5 border-b border-line py-3 lg:grid-cols-[38px_58px_minmax(0,1fr)_auto] lg:gap-[18px] lg:border-b-0 lg:px-1.5"
            >
              <Rank n={i + 2} />
              <BookCover
                slug={book.slug}
                title={book.title}
                titleUr={book.titleUr}
                coverPath={book.edition.coverPath}
                sizes="58px"
                bare
                className="shadow-[0_8px_12px_-6px_rgb(70_20_32/0.5)]"
              />
              <span className="min-w-0">
                <span className="block font-serif text-[17px] leading-[1.2] font-[620] group-hover:underline lg:text-lg">
                  {book.title}
                </span>
                <span className="block truncate text-sm text-ink-3">{authors(book)}</span>
              </span>
              <Price book={book} className="text-base lg:text-[17px]" />
              <LinkPending />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A place in the list, large in the headline face. The list is ordered, so screen readers have the number already. */
const Rank = ({ n }: { n: number }) => (
  <span aria-hidden className="font-serif text-[27px] leading-none font-[650] text-brand lg:text-[32px]">
    {n}
  </span>
);

function Price({ book, className }: { book: WorkCard; className?: string }) {
  const { pricePaisa, wasPaisa } = book.edition.price;
  return (
    <span className={`font-extrabold whitespace-nowrap tabular-nums ${className}`}>
      {formatPKR(pricePaisa)}
      {wasPaisa != null && (
        <s className="ml-2 text-sm font-medium text-faint">
          <span className="sr-only">was </span>
          {formatPKR(wasPaisa)}
        </s>
      )}
    </span>
  );
}
