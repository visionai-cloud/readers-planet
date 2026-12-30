import { formatPKR } from '@rp/shared';
import type { WorkCard } from '@rp/shared/catalog';
import { ratingLabel } from '@rp/shared/content';
import Link from 'next/link';
import { Fragment } from 'react';
import { editionLabel } from '@/lib/edition';
import { authorHref, bookHref } from '@/lib/routes';
import { stockStatus, STOCK_DOT } from '@/lib/stock';
import { cn } from '@/lib/utils';
import { BookCover } from './book-cover';
import { CardAction } from './card-action';
import { QuickViewButton } from './quick-view';
import { StandingBook } from './standing-book';
import { WishlistButton } from './wishlist-button';

const DOT = STOCK_DOT;

/**
 * A book in a shelf or listing: the cover as a standing book with its heart, title, authors, Goodreads rating, edition
 * (desktop), price, stock, and the button to add it to the cart. `eager` for cards in the first screen of a list:
 * their covers load at once, with high priority (the page's largest paint), not lazily. `onBoard`: the cover stands on
 * a piece of oak shelf (listings, inside an element that sets --shelf-pad).
 */
export function BookCard({
  book,
  eager = false,
  onBoard = false,
}: {
  book: WorkCard;
  eager?: boolean;
  onBoard?: boolean;
}) {
  const href = bookHref(book.slug);
  const { edition } = book;
  const { price } = edition;
  const stock = stockStatus(edition.availability);
  const author = book.authors[0]?.name;
  const rating = book.rating && ratingLabel(book.rating);

  return (
    <article className="flex h-full min-w-0 flex-col">
      {/* The title link below is the one in the tab order; the cover is a larger tap target for the same page. */}
      <div className={cn('group relative', onBoard && 'on-board')}>
        <Link href={href} tabIndex={-1} aria-hidden className="flex">
          <StandingBook languageCode={edition.languageCode}>
            <BookCover
              slug={book.slug}
              title={book.title}
              titleUr={book.titleUr}
              author={book.authors[0]?.name}
              coverPath={edition.coverPath}
              sizes="(min-width: 1024px) 190px, 156px"
              eager={eager}
            />
          </StandingBook>
        </Link>
        <QuickViewButton
          slug={book.slug}
          title={book.title}
          author={author}
          editionId={edition.id}
          className={cn(onBoard && 'right-20 bottom-7 left-[30px]')}
        />
        <WishlistButton
          slug={book.slug}
          title={book.title}
          variant="overlay"
          className={cn('absolute', onBoard ? 'right-5 bottom-6 lg:right-7 lg:bottom-7' : 'right-2.5 bottom-2.5')}
        />
      </div>
      <div className="flex flex-1 flex-col gap-1 pt-[18px]">
        <h3 className="font-serif text-[16.5px] leading-[1.24] font-[620] lg:text-[17.5px]">
          <Link href={href} className="line-clamp-2 hover:underline">
            {book.title}
          </Link>
        </h3>
        {book.authors.length > 0 && (
          <p className="truncate text-sm text-ink-3 lg:text-[14.5px]">
            {book.authors.map((a, i) => (
              <Fragment key={a.slug}>
                {i > 0 && ', '}
                <Link href={authorHref(a.slug)} className="hover:underline">
                  {a.name}
                </Link>
              </Fragment>
            ))}
          </p>
        )}
        <p className="hidden text-[13px] text-faint lg:block">{editionLabel(edition.format, edition.languageCode)}</p>
        {/* Says whose rating it is where shoppers see it: a bare "3.87" reads as the shop's own score. One star and the
            exact average, since a row of stars and the count leave no room for "on Goodreads" on a phone's card. */}
        {rating && (
          <p className="flex items-center gap-1 text-[13px] text-ink-3 lg:text-sm">
            <span aria-hidden className="text-star">
              ★
            </span>
            <span aria-hidden>{rating.value} on Goodreads</span>
            <span className="sr-only">
              Rated {rating.value} out of 5 from {rating.count}
            </span>
          </p>
        )}
        <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
          <span className="text-[17px] font-extrabold lg:text-lg">{formatPKR(price.pricePaisa)}</span>
          {price.wasPaisa != null && (
            <s className="text-[13px] text-faint">
              <span className="sr-only">was </span>
              {formatPKR(price.wasPaisa)}
            </s>
          )}
          {price.percentOff != null && <span className="text-[13px] font-bold text-bad">−{price.percentOff}%</span>}
        </p>
        <p className="flex items-start gap-1.5 text-[13px] leading-snug text-ink-3 lg:text-sm">
          <span aria-hidden className={cn('mt-[5px] size-[7px] shrink-0 rounded-full', DOT[stock.tone])} />
          {stock.label}
        </p>
        <div className="mt-auto pt-1">
          <CardAction editionId={edition.id} title={book.title} state={edition.availability.state} />
        </div>
      </div>
    </article>
  );
}
