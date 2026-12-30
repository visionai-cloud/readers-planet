import type { WorkCard } from '@rp/shared/catalog';
import Link from 'next/link';
import { BookCard } from '@/components/store/book-card';
import { EmptyPage, EmptyText } from '@/components/store/empty/empty-page';
import { GapInShelf } from '@/components/store/empty/scenes';
import { SearchBox } from '@/components/store/search-box';
import { buttonVariants } from '@/components/ui/button';
import { requestBookHref, searchHref } from '@/lib/routes';
import { inArabicScript } from '@/lib/script';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';

const count = new Intl.NumberFormat('en');

/** The words searched for, in quotes: Urdu ones in their own face, with the room it needs. */
const Words = ({ q }: { q: string }) =>
  inArabicScript(q) ? (
    <>
      “
      <span lang="ur" dir="rtl" className="inline-block max-w-full font-urdu text-[0.7em] leading-[2.1] font-medium">
        {q}
      </span>
      ”
    </>
  ) : (
    <>“{q}”</>
  );

/**
 * A search that found nothing: the words again, to change; the closest matches from shorter searches, when there are
 * any; and a way to ask for the book (Request this book, with the title filled in, or WhatsApp).
 */
export function NoResults({ q, closest }: { q: string; closest: { q: string; total: number; items: WorkCard[] }[] }) {
  const { whatsapp } = storeConfig();
  return (
    <>
      <EmptyPage
        title={
          <>
            {closest.length ? 'No exact matches for' : 'No books match'} <Words q={q} />
          </>
        }
        drawing={<GapInShelf />}
        ownSearch
        resultsBelow={closest.length > 0}
      >
        <EmptyText>
          {closest.length
            ? 'Here are the closest matches from shorter searches.'
            : 'Check the spelling, or try the author’s name, the publisher or the ISBN.'}
        </EmptyText>
        <SearchBox large className="mt-5 max-w-[520px] lg:mt-[26px]" />
        {closest.length === 0 && (
          <Link
            href="/books"
            className={buttonVariants({ variant: 'outline', className: 'mt-[22px] h-[52px] px-6 lg:mt-7' })}
          >
            Browse all books
          </Link>
        )}
      </EmptyPage>

      <div className="mx-auto max-w-[1280px] px-4 pb-14 lg:px-8 lg:pb-[84px]">
        {closest.map((c, i) => (
          <section key={c.q} aria-labelledby={`closest-${i}`} className="mb-12 lg:mb-16">
            <div className="flex items-baseline justify-between gap-4">
              <h2
                id={`closest-${i}`}
                className="min-w-0 font-serif text-2xl leading-tight font-[650] tracking-tight break-words lg:text-[32px]"
              >
                Results for <Words q={c.q} />{' '}
                <span className="font-sans text-[15px] font-normal tracking-normal text-ink-3">
                  {count.format(c.total)}
                </span>
              </h2>
              <Link
                href={searchHref(c.q)}
                className="inline-flex min-h-11 shrink-0 items-center font-bold underline underline-offset-4 hover:decoration-2"
              >
                See all {count.format(c.total)}
                <span className="sr-only"> results for “{c.q}”</span>
              </Link>
            </div>
            <ul className="-mx-1.5 mt-2 grid grid-cols-2 gap-y-9 [--shelf-pad:10px] sm:grid-cols-3 lg:mx-0 lg:grid-cols-4 lg:[--shelf-pad:15px]">
              {c.items.map((book) => (
                <li key={book.slug} className="min-w-0 px-(--shelf-pad)">
                  <BookCard book={book} onBoard />
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section
          aria-labelledby="still-cant-find"
          className="flex flex-wrap items-center justify-between gap-x-8 gap-y-6 rounded-[28px] bg-soft px-[22px] py-[26px] lg:px-10 lg:py-8"
        >
          <div className="min-w-0">
            <h2 id="still-cant-find" className="font-serif text-[23px] leading-[1.15] font-[650] lg:text-[27px]">
              Still can’t find it?
            </h2>
            <p className="mt-2 max-w-[640px] text-ink-3">
              Tell us the title and we’ll try to get it for you. We reply with a price and a delivery date, with no
              obligation to buy.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href={requestBookHref(q)} className={buttonVariants({ className: 'h-[52px] px-6' })}>
              Request this book
            </Link>
            {whatsapp && (
              <a
                href={whatsappHref(whatsapp, whatsappText(`I’m looking for “${q}”`))}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'outline', className: 'h-[52px] px-6' })}
              >
                Ask on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
              </a>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
