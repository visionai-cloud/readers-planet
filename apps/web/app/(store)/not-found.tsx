import Link from 'next/link';
import { EmptyPage, EmptyText } from '@/components/store/empty/empty-page';
import { TornPage } from '@/components/store/empty/scenes';
import { SearchBox } from '@/components/store/search-box';
import { getNavCategories } from '@/lib/api';
import { booksHref, CATEGORIES_HREF, categoryHref, REQUEST_BOOK_HREF } from '@/lib/routes';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';

const CHIP =
  'inline-flex min-h-11 items-center rounded-full border border-line-strong/50 bg-soft px-4 text-sm font-semibold whitespace-nowrap hover:bg-brand-soft';
const LINK = 'font-bold text-ink underline underline-offset-4 hover:decoration-2';

/**
 * A missing page inside the store, with the store's header and footer: a search, the main shelves and departments, and
 * who to ask. Addresses with no page at all show it too (app/global-not-found.tsx).
 */
export default async function StoreNotFound() {
  const departments = (await getNavCategories()).slice(0, 4);
  const { whatsapp } = storeConfig();
  const shelves = [
    { name: 'Bestsellers', href: booksHref({ sort: 'bestselling' }) },
    { name: 'New releases', href: booksHref() },
    ...departments.map((d) => ({ name: d.name, href: categoryHref(d.path) })),
    { name: 'All categories', href: CATEGORIES_HREF },
  ];
  return (
    <EmptyPage title="This page isn’t on our shelves" drawing={<TornPage />} ownSearch>
      <EmptyText>The link may be old, or the book may have moved. Search for it, or start from a category.</EmptyText>
      <SearchBox large className="mt-5 max-w-[520px] lg:mt-[26px]" />
      <nav aria-label="Shelves" className="mt-5 max-w-[540px]">
        {/* Phones: one row to swipe, to the edge of the screen. */}
        <ul className="relative -mr-4 flex gap-2.5 overflow-x-auto pr-4 [scrollbar-width:none] lg:mr-0 lg:flex-wrap lg:overflow-visible lg:pr-0 [&::-webkit-scrollbar]:hidden">
          {shelves.map((s) => (
            <li key={s.href} className="shrink-0">
              <Link href={s.href} className={CHIP}>
                {s.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mt-[18px] text-ink-3">
        Looking for something specific?{' '}
        {whatsapp && (
          <>
            <a
              href={whatsappHref(whatsapp, whatsappText('I’m looking for a book'))}
              target="_blank"
              rel="noreferrer"
              className={LINK}
            >
              Ask us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
            </a>{' '}
            or{' '}
          </>
        )}
        <Link href={REQUEST_BOOK_HREF} className={LINK}>
          {whatsapp ? 'request a book' : 'Request a book'}
        </Link>
        .
      </p>
    </EmptyPage>
  );
}
