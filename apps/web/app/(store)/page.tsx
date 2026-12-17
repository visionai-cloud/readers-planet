import { formatPakistaniMobile } from '@rp/shared';
import type { WorkCard } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import type { ReactNode } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { Shelf } from '@/components/store/shelf';
import { buttonVariants } from '@/components/ui/button';
import { getNavCategories, getWorks, optional, type WorksQuery } from '@/lib/api';
import { booksHref, categoryHref } from '@/lib/routes';
import { storeConfig } from '@/lib/store';

export const metadata: Metadata = {
  title: { absolute: 'Readers Planet: books delivered across Pakistan' },
  description:
    'Buy books online in Pakistan and pay cash on delivery. English and Urdu books, new releases and pre-orders.',
};

const SHELF_SIZE = 12;

/** The homepage shelves: what each one loads, and the listing its "View all" opens. */
const SHELVES: { id: string; title: string; titleUr?: string; query: WorksQuery; href: string }[] = [
  { id: 'shelf-new', title: 'New releases', query: { sort: 'newest' }, href: booksHref({ sort: 'newest' }) },
  { id: 'shelf-best', title: 'Bestsellers', query: { sort: 'bestselling' }, href: booksHref({ sort: 'bestselling' }) },
  {
    id: 'shelf-soon',
    title: 'Coming soon',
    query: { sort: 'newest', availability: ['preorder'] },
    href: booksHref({ availability: ['preorder'] }),
  },
  {
    id: 'shelf-urdu',
    title: 'Urdu books',
    titleUr: 'اردو کتب',
    query: { sort: 'newest', language: ['ur'] },
    href: booksHref({ language: ['ur'] }),
  },
];

export default async function HomePage() {
  // Each shelf on its own: one failing query hides that shelf, not the page.
  const [categories, ...loaded] = await Promise.all([
    getNavCategories(),
    ...SHELVES.map(({ title, query }) =>
      optional(
        getWorks({ pageSize: SHELF_SIZE, facets: false, ...query }).then((r) => r.items),
        `the ${title} shelf`,
      ),
    ),
  ]);
  // Every shelf failing means the catalog is down: show the error page, with Try again, not an empty store.
  if (loaded.every((books) => books === null)) throw new Error('The catalog API is unavailable');
  const shelves = SHELVES.map((s, i) => ({ ...s, books: loaded[i] ?? [] }));
  const newest = shelves[0]!.books;
  const { whatsapp } = storeConfig();

  return (
    <>
      {categories.length > 0 && (
        <nav aria-label="Popular categories" className="pt-3.5 lg:hidden">
          <ul className="relative flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((c) => (
              <li key={c.path} className="shrink-0">
                <Link
                  href={categoryHref(c.path)}
                  className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-input bg-surface px-3.5 text-sm font-semibold whitespace-nowrap hover:bg-soft"
                >
                  {c.name}
                  <LinkPending />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <Hero covers={newest.slice(0, 3)} />

      {shelves.map(({ id, title, titleUr, href, books }) => (
        <Shelf key={id} id={id} title={title} titleUr={titleUr} href={href} books={books} />
      ))}

      <section aria-label="Buying from Readers Planet" className="mt-10 border-y border-line bg-soft lg:mt-20">
        <ul className="mx-auto grid max-w-[1280px] grid-cols-2 gap-x-4 gap-y-[18px] px-4 py-6 lg:grid-cols-3 lg:gap-x-10 lg:px-8 lg:py-10">
          <TrustPoint title="Cash on delivery">Pay when your books arrive.</TrustPoint>
          <TrustPoint title="Across Pakistan">Delivery charges are shown before you order.</TrustPoint>
          {whatsapp && <TrustPoint title="WhatsApp help">{formatPakistaniMobile(whatsapp)}</TrustPoint>}
        </ul>
      </section>
    </>
  );
}

function Hero({ covers }: { covers: WorkCard[] }) {
  return (
    <section className="mx-4 mt-4 lg:mx-auto lg:mt-0 lg:grid lg:max-w-[1280px] lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-8 lg:pt-[52px] lg:pb-4">
      <div className="flex flex-col gap-3 rounded-[14px] bg-ink px-5 py-[22px] text-paper lg:gap-[22px] lg:rounded-none lg:bg-transparent lg:p-0 lg:text-ink">
        <h1 className="font-serif text-[27px] leading-[1.12] font-bold tracking-tight text-balance lg:text-[46px] lg:leading-[1.08]">
          Books delivered across Pakistan. Pay when they arrive.
        </h1>
        <p className="text-[15px] text-on-dark-2 lg:max-w-[560px] lg:text-lg lg:leading-relaxed lg:text-ink-3">
          Cash on delivery, and we confirm every order by phone or WhatsApp before it ships.
        </p>
        <div className="flex flex-wrap gap-2.5 lg:gap-3">
          <Link
            href={booksHref({ sort: 'bestselling' })}
            className={buttonVariants({ className: 'lg:h-[50px] lg:px-[26px]' })}
          >
            Browse bestsellers
          </Link>
        </div>
      </div>
      {covers.length === 3 && <CoverFan covers={covers} />}
    </section>
  );
}

const FAN = [
  'top-[34px] -ml-[230px] w-[176px] -rotate-7',
  'top-1 z-10 -ml-[95px] w-[190px]',
  'top-10 ml-[58px] w-[176px] rotate-7',
] as const;

/** Three of the newest books fanned on a shelf: desktop only, decorative (the books are listed just below). */
function CoverFan({ covers }: { covers: WorkCard[] }) {
  return (
    <div aria-hidden className="relative hidden h-[340px] min-w-0 lg:block">
      {covers.map((b, i) => (
        <div
          key={b.slug}
          className={`absolute left-1/2 shadow-[0_18px_30px_-14px_color-mix(in_srgb,var(--color-ink)_50%,transparent)] ${FAN[i]}`}
        >
          <BookCover
            slug={b.slug}
            title={b.title}
            titleUr={b.titleUr}
            author={b.authors[0]?.name}
            coverPath={b.edition.coverPath}
            sizes="190px"
          />
        </div>
      ))}
      <div className="absolute inset-x-[8%] top-[300px] h-3 rounded-[2px] bg-shelf shadow-[0_10px_16px_-10px_color-mix(in_srgb,var(--color-ink)_45%,transparent)]" />
    </div>
  );
}

function TrustPoint({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <strong className="lg:text-lg">{title}</strong>
      <span className="text-[13px] text-ink-3 lg:text-[15px]">{children}</span>
    </li>
  );
}
