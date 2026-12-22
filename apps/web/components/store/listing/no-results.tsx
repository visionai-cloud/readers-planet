import type { WorkCard } from '@rp/shared/catalog';
import Link from 'next/link';
import { BookCard } from '@/components/store/book-card';
import { buttonVariants } from '@/components/ui/button';
import { requestBookHref, searchHref } from '@/lib/routes';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';
import { Breadcrumbs } from './breadcrumbs';

const count = new Intl.NumberFormat('en');

/**
 * A search that found nothing (design: NoResults.dc.html): the closest matches from shorter searches, when there are
 * any, and a way to ask for the book (Request this book, with the title filled in, or WhatsApp).
 */
export function NoResults({ q, closest }: { q: string; closest: { q: string; total: number; items: WorkCard[] }[] }) {
  const { whatsapp } = storeConfig();
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-4 pt-3 pb-12 lg:px-8 lg:pt-6">
      <div className="flex flex-col gap-2">
        <Breadcrumbs
          trail={[
            { name: 'Home', path: '/' },
            { name: 'Search', path: '/search' },
          ]}
        />
        <h1 className="max-w-3xl font-serif text-[28px] leading-tight font-bold text-balance lg:text-[36px]">
          {closest.length ? `No exact matches for “${q}”` : `No books match “${q}”`}
        </h1>
        <p className="text-ink-2">
          {closest.length
            ? 'Here are the closest matches from shorter searches.'
            : 'Check the spelling, or try the author’s name, the publisher or the ISBN.'}
        </p>
      </div>

      {closest.map((c, i) => (
        <section key={c.q} aria-labelledby={`closest-${i}`} className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id={`closest-${i}`} className="font-serif text-xl font-bold">
              Results for “{c.q}”{' '}
              <span className="font-sans text-sm font-normal text-ink-3">{count.format(c.total)}</span>
            </h2>
            <Link href={searchHref(c.q)} className="shrink-0 text-sm font-bold underline underline-offset-2">
              See all {count.format(c.total)}
              <span className="sr-only"> results for “{c.q}”</span>
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {c.items.map((book) => (
              <li key={book.slug} className="min-w-0">
                <BookCard book={book} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section
        aria-labelledby="still-cant-find"
        className="flex max-w-2xl flex-col gap-3 rounded-xl border border-marigold/40 bg-marigold-soft p-5"
      >
        <h2 id="still-cant-find" className="font-sans text-base font-bold">
          Still can’t find it?
        </h2>
        <p className="text-sm text-ink-2">
          Tell us the title and we’ll try to get it for you. We reply with a price and a delivery date, with no
          obligation to buy.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Link href={requestBookHref(q)} className={buttonVariants({ variant: 'dark' })}>
            Request this book
          </Link>
          {whatsapp && (
            <a
              href={whatsappHref(whatsapp, whatsappText(`I’m looking for “${q}”`))}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              Ask on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
            </a>
          )}
        </div>
      </section>
    </div>
  );
}
