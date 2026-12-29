import { SearchIcon } from 'lucide-react';
import Link from 'next/link';
import { getNavCategories } from '@/lib/api';
import { COVER_PALETTE } from '@/lib/covers';
import { booksHref, CATEGORIES_HREF, categoryHref, REQUEST_BOOK_HREF } from '@/lib/routes';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';

const CHIP =
  'inline-flex min-h-11 items-center rounded-full border border-input bg-surface px-4 text-sm font-semibold hover:bg-soft lg:min-h-9';

/**
 * A missing page inside the store, with the store's header and footer (design: NotFound.dc.html): a search, the main
 * shelves and departments, and who to ask. Unknown addresses come here too ([...missing]).
 */
export default async function StoreNotFound() {
  const departments = (await getNavCategories()).slice(0, 4);
  const { whatsapp } = storeConfig();
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 px-4 py-14 text-center lg:py-20">
      {/* Three books on a shelf, one leaning: the design's drawing, in the cover colours. */}
      <div aria-hidden className="flex flex-col items-center">
        <div className="flex items-end gap-1.5">
          <span className="h-[72px] w-[30px] rounded-[2px]" style={{ background: COVER_PALETTE[2]!.bg }} />
          <span className="h-14 w-[26px] rounded-[2px]" style={{ background: COVER_PALETTE[3]!.bg }} />
          <span
            className="h-16 w-[30px] origin-bottom-left rotate-[14deg] rounded-[2px]"
            style={{ background: COVER_PALETTE[0]!.bg }}
          />
        </div>
        <span className="h-1.5 w-36 rounded-sm bg-shelf" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl leading-tight font-bold text-balance lg:text-[40px]">
          This page isn’t on our shelves
        </h1>
        <p className="text-ink-2">
          The link may be old, or the book may have moved. Search for it, or start from a category.
        </p>
      </div>
      <form action="/search" role="search" className="flex w-full max-w-md">
        <label htmlFor="missing-q" className="sr-only">
          Search books
        </label>
        <input
          id="missing-q"
          name="q"
          type="search"
          required
          minLength={2}
          maxLength={100}
          placeholder="Title, author or ISBN"
          className="h-12 min-w-0 flex-1 rounded-l-full border-[1.5px] border-r-0 border-input bg-surface pr-3 pl-5"
        />
        <button
          type="submit"
          className="inline-flex h-12 items-center gap-2 rounded-r-full bg-primary px-5 font-bold text-primary-foreground hover:bg-primary-hover"
        >
          <SearchIcon aria-hidden className="size-4" />
          Search
        </button>
      </form>
      <nav aria-label="Shelves">
        <ul className="flex flex-wrap justify-center gap-2">
          <li>
            <Link href={booksHref({ sort: 'bestselling' })} className={CHIP}>
              Bestsellers
            </Link>
          </li>
          <li>
            <Link href={booksHref()} className={CHIP}>
              New releases
            </Link>
          </li>
          {departments.map((d) => (
            <li key={d.path}>
              <Link href={categoryHref(d.path)} className={CHIP}>
                {d.name}
              </Link>
            </li>
          ))}
          <li>
            <Link href={CATEGORIES_HREF} className={CHIP}>
              All categories
            </Link>
          </li>
        </ul>
      </nav>
      <p className="text-sm text-ink-2">
        Looking for something specific?{' '}
        {whatsapp && (
          <>
            <a
              href={whatsappHref(whatsapp, whatsappText('I’m looking for a book'))}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-ink underline"
            >
              Ask us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
            </a>{' '}
            or{' '}
          </>
        )}
        <Link href={REQUEST_BOOK_HREF} className="font-semibold text-ink underline">
          {whatsapp ? 'request a book' : 'Request a book'}
        </Link>
        .
      </p>
    </div>
  );
}
