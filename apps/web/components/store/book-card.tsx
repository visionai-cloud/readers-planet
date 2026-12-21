import { formatPKR } from '@rp/shared';
import type { WorkCard } from '@rp/shared/catalog';
import { ratingLabel } from '@rp/shared/content';
import Link from 'next/link';
import { Fragment } from 'react';
import { editionLabel } from '@/lib/edition';
import { authorHref, bookHref } from '@/lib/routes';
import { stockStatus, type StockTone } from '@/lib/stock';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';
import { cn } from '@/lib/utils';
import { BookCover } from './book-cover';
import { CardAction } from './card-action';
import { QuickView } from './quick-view';
import { WishlistButton } from './wishlist-button';

const DOT: Record<StockTone, string> = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' };

/** Five stars, filled to the nearest whole one (the number beside them is exact). */
const stars = (hundredths: number) => {
  const full = Math.round(hundredths / 100);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
};

/**
 * A book in a shelf or listing: cover on its shelf line, title, authors, Goodreads rating, edition (desktop), price,
 * stock, and the button to add it to the cart. `eager` for cards in the first screen of a list: their covers load at
 * once, with high priority (the page's largest paint), not lazily.
 */
export function BookCard({ book, eager = false }: { book: WorkCard; eager?: boolean }) {
  const href = bookHref(book.slug);
  const { edition } = book;
  const { price } = edition;
  const stock = stockStatus(edition.availability);
  const author = book.authors[0]?.name;
  const { whatsapp } = storeConfig();
  const notifyHref =
    whatsapp &&
    whatsappHref(
      whatsapp,
      whatsappText(`please tell me when ${book.title}${author ? ` by ${author}` : ''} is back in stock`),
    );
  const rating = book.rating && ratingLabel(book.rating);

  return (
    <article className="flex min-w-0 flex-col">
      {/* The title link below is the one in the tab order; the cover is a larger tap target for the same page. */}
      <div className="group relative">
        <Link href={href} tabIndex={-1} aria-hidden className="flex px-1.5 lg:px-2.5">
          <BookCover
            slug={book.slug}
            title={book.title}
            titleUr={book.titleUr}
            author={book.authors[0]?.name}
            coverPath={edition.coverPath}
            sizes="(min-width: 1024px) 190px, 128px"
            eager={eager}
          />
        </Link>
        <QuickView slug={book.slug} title={book.title} author={author} editionId={edition.id} />
        <WishlistButton
          slug={book.slug}
          title={book.title}
          variant="overlay"
          className="absolute top-1.5 right-3 lg:top-2 lg:right-[18px]"
        />
      </div>
      <div
        aria-hidden
        className="-mx-2 h-2 bg-shelf shadow-[0_8px_10px_-8px_color-mix(in_srgb,var(--color-ink)_40%,transparent)] lg:-mx-3 lg:h-2.5"
      />
      <div className="flex flex-col gap-[3px] pt-3 lg:gap-[5px] lg:pt-3.5">
        <h3 className="font-serif text-[15px] leading-[1.3] font-semibold lg:text-base">
          <Link href={href} className="line-clamp-2 min-h-[2.6em] hover:underline">
            {book.title}
          </Link>
        </h3>
        {book.authors.length > 0 && (
          <p className="truncate text-[13px] text-ink-3 lg:text-sm">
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
        {book.rating && rating && (
          <p className="flex items-center gap-1.5 text-xs text-ink-2 lg:text-[13px]">
            <span aria-hidden className="text-star lg:hidden">
              ★
            </span>
            <span aria-hidden className="hidden tracking-[1px] text-star lg:inline">
              {stars(book.rating.rating)}
            </span>
            <span aria-hidden>
              {rating.value} <span className="text-ink-3">({book.rating.count.toLocaleString('en')})</span>
            </span>
            <span className="sr-only">
              Rated {rating.value} out of 5 from {rating.count}
            </span>
          </p>
        )}
        <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
          <span className="text-base font-extrabold lg:text-[17px]">{formatPKR(price.pricePaisa)}</span>
          {price.wasPaisa != null && (
            <s className="text-[13px] text-faint">
              <span className="sr-only">was </span>
              {formatPKR(price.wasPaisa)}
            </s>
          )}
          {price.percentOff != null && <span className="text-[13px] font-bold text-bad">−{price.percentOff}%</span>}
        </p>
        <p className="flex items-start gap-1.5 text-xs leading-snug text-ink-2 lg:text-[13px]">
          <span aria-hidden className={cn('mt-[5px] size-[7px] shrink-0 rounded-full', DOT[stock.tone])} />
          {stock.label}
        </p>
        <CardAction
          editionId={edition.id}
          title={book.title}
          state={edition.availability.state}
          notifyHref={notifyHref}
        />
      </div>
    </article>
  );
}
