import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import type { CategoryNode, WorkCard } from '@rp/shared/catalog';
import type { StoreSettings } from '@rp/shared/content';
import { BanknoteIcon, MessageSquareIcon, Undo2Icon, TruckIcon, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { LinkPending } from '@/components/store/link-pending';
import { Shelf } from '@/components/store/shelf';
import { SocialFeed } from '@/components/store/social-feed';
import { buttonVariants } from '@/components/ui/button';
import {
  getDeliveryZones,
  getNavCategories,
  getPrintOffer,
  getSocialPosts,
  getStoreContent,
  getWorks,
  optional,
  type WorksQuery,
} from '@/lib/api';
import { categoryCount, popularCategories } from '@/lib/categories';
import { freeDelivery } from '@/lib/delivery';
import {
  booksHref,
  CATEGORIES_HREF,
  categoryHref,
  helpHref,
  PRINT_HREF,
  REQUEST_BOOK_HREF,
  SALE_HREF,
} from '@/lib/routes';
import { storeConfig } from '@/lib/store';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: { absolute: 'Readers Planet: books delivered across Pakistan' },
  description:
    'Buy books online in Pakistan and pay cash on delivery. English and Urdu books, new releases and pre-orders.',
};

const SHELF_SIZE = 12;

/** The homepage shelves (design: m-home.html, Main.dc.html): what each loads, and the listing its "View all" opens. */
const SHELVES: { id: string; title: string; titleUr?: string; note?: string; query: WorksQuery; href: string }[] = [
  {
    id: 'shelf-new',
    title: 'New releases',
    note: 'Newest on our shelves',
    query: { sort: 'newest' },
    href: booksHref({ sort: 'newest' }),
  },
  {
    id: 'shelf-best',
    title: 'Bestsellers',
    note: 'What readers ordered most in the last 90 days',
    query: { sort: 'bestselling' },
    href: booksHref({ sort: 'bestselling' }),
  },
  {
    id: 'shelf-soon',
    title: 'Coming soon',
    note: 'Order now, and we send them when they are out',
    query: { sort: 'newest', availability: ['preorder'] },
    href: booksHref({ availability: ['preorder'] }),
  },
  {
    id: 'shelf-urdu',
    title: 'Urdu literature',
    titleUr: 'اردو ادب',
    query: { sort: 'newest', language: ['ur'] },
    href: booksHref({ language: ['ur'] }),
  },
];

/** "Browse the shelves" on desktop: the top categories, then the busiest subcategories. */
const BROWSE_CHIPS = 10;

export default async function HomePage() {
  // Each shelf on its own: one failing query hides that shelf, not the page.
  const [categories, content, print, zones, sale, posts, ...loaded] = await Promise.all([
    getNavCategories(),
    getStoreContent(),
    getPrintOffer(),
    optional(getDeliveryZones(), 'delivery charges'),
    optional(getWorks({ sale: true, pageSize: 1, facets: false }), 'books on sale'),
    getSocialPosts(),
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
  const [first, ...rest] = shelves;
  const { whatsapp } = storeConfig();
  const free = zones ? freeDelivery(zones) : null;
  const returnsPublished = content.pages.some((p) => p.slug === 'returns');

  return (
    <>
      <PhoneChips categories={categories} sale={(sale?.total ?? 0) > 0} />
      <Hero covers={first!.books.slice(0, 3)} />
      <BrowseShelves categories={categories} />

      {first && <Shelf id={first.id} title={first.title} note={first.note} href={first.href} books={first.books} />}
      {print.open && <PrintBand />}
      {rest.map(({ id, title, titleUr, note, href, books }) => (
        <Shelf key={id} id={id} title={title} titleUr={titleUr} note={note} href={href} books={books} />
      ))}
      {print.open && <PrintTeaser />}
      <SocialFeed posts={posts} settings={content.settings} />

      <Promises
        whatsapp={whatsapp}
        settings={content.settings}
        free={free}
        returns={returnsPublished && content.settings.returnDays != null}
      />
    </>
  );
}

const CHIP =
  'relative inline-flex min-h-10 items-center gap-1.5 rounded-full border border-input bg-surface px-3.5 text-sm font-semibold whitespace-nowrap hover:bg-soft';

/** Phones: a swipeable row of chips under the header, Bestsellers first (as in the design), Sale last when any is. */
function PhoneChips({ categories, sale }: { categories: CategoryNode[]; sale: boolean }) {
  const chips = [
    { label: 'Bestsellers', href: booksHref({ sort: 'bestselling' }) },
    ...categories.map((c) => ({ label: c.name, href: categoryHref(c.path) })),
    ...(sale ? [{ label: 'Sale', href: SALE_HREF }] : []),
  ];
  return (
    <nav aria-label="Popular categories" className="pt-3.5 lg:hidden">
      <ul className="relative flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chips.map((c, i) => (
          <li key={c.href} className="shrink-0">
            <Link href={c.href} className={cn(CHIP, i === 0 && 'border-ink bg-ink text-surface hover:bg-ink')}>
              {c.label}
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Hero({ covers }: { covers: WorkCard[] }) {
  return (
    <section className="mx-4 mt-4 lg:mx-auto lg:mt-0 lg:grid lg:max-w-[1280px] lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-8 lg:pt-[52px] lg:pb-9">
      <div className="flex flex-col gap-3 rounded-[14px] bg-ink px-5 py-[22px] text-paper lg:gap-[22px] lg:rounded-none lg:bg-transparent lg:p-0 lg:text-ink">
        <h1 className="font-serif text-[27px] leading-[1.12] font-bold tracking-tight text-balance lg:text-[46px] lg:leading-[1.08] lg:tracking-[-0.02em]">
          Books delivered across Pakistan. Pay when they arrive.
        </h1>
        <p className="text-[15px] text-on-dark-2 lg:max-w-[560px] lg:text-lg lg:leading-relaxed lg:text-ink-3">
          <span className="hidden lg:inline">
            New and imported titles, Urdu literature and exam prep. Cash on delivery, and we
          </span>
          <span className="lg:hidden">We</span> confirm every order by phone or WhatsApp before it ships.
        </p>
        <div className="flex flex-wrap gap-2.5 lg:gap-3">
          <Link
            href={booksHref({ sort: 'bestselling' })}
            className={buttonVariants({ className: 'lg:h-[50px] lg:px-[26px] lg:font-semibold' })}
          >
            Browse bestsellers
          </Link>
          <Link
            href={REQUEST_BOOK_HREF}
            className={buttonVariants({
              variant: 'on-dark',
              className:
                'lg:h-[50px] lg:border-ink lg:px-6 lg:font-semibold lg:text-ink lg:hover:bg-ink lg:hover:text-paper',
            })}
          >
            <span className="lg:hidden">Request a book</span>
            <span className="hidden lg:inline">Request a book we don&apos;t have</span>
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
            // The middle cover is the desktop hero's largest image: load it at once.
            eager={i === 1}
          />
        </div>
      ))}
      <div className="absolute inset-x-[8%] top-[300px] h-3 rounded-[2px] bg-shelf shadow-[0_10px_16px_-10px_color-mix(in_srgb,var(--color-ink)_45%,transparent)]" />
    </div>
  );
}

/** Desktop: "Browse the shelves", chips for the top categories and the busiest subcategories, and All categories. */
function BrowseShelves({ categories }: { categories: CategoryNode[] }) {
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="browse" className="mx-auto hidden max-w-[1280px] flex-col gap-4 px-8 py-1 lg:flex">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="browse" className="font-serif text-2xl font-semibold">
          Browse the shelves
        </h2>
        <Link href={CATEGORIES_HREF} className="relative text-[15px] font-semibold underline underline-offset-2">
          All {categoryCount(categories)} categories
          <LinkPending />
        </Link>
      </div>
      <ul className="flex flex-wrap gap-2.5">
        {popularCategories(categories, BROWSE_CHIPS).map((c) => (
          <li key={c.path}>
            <Link
              href={categoryHref(c.path)}
              className="relative inline-flex min-h-11 items-center gap-2.5 rounded-full border border-input bg-surface px-[18px] text-[15px] font-medium hover:bg-soft"
            >
              {c.name}
              {c.nameUr && (
                <span lang="ur" dir="rtl" className="font-urdu text-sm leading-[1.6] text-ink-3">
                  {c.nameUr}
                </span>
              )}
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Desktop: the print-on-demand band between the shelves. */
function PrintBand() {
  return (
    <section aria-labelledby="print-band" className="mx-auto mt-16 hidden max-w-[1280px] px-8 lg:block">
      <div className="grid grid-cols-2 items-center gap-8 rounded-2xl bg-ink px-11 py-10 text-paper">
        <div className="flex min-w-0 flex-col gap-3.5">
          <p className="text-sm font-semibold text-marigold-light">New service: print on demand</p>
          <h2 id="print-band" className="font-serif text-[34px] leading-[1.12] font-bold">
            Print your book from a PDF. One copy or a hundred.
          </h2>
          <p className="max-w-[520px] text-on-dark-2">
            Choose the size, paperback or hardcover, and paper. See the price straight away, upload your file, and we
            check it before printing.
          </p>
          <div className="mt-1 flex flex-wrap gap-3">
            <Link href={`${PRINT_HREF}#price`} className={buttonVariants({ className: 'h-[50px] px-6' })}>
              Get a price
            </Link>
            <Link href={PRINT_HREF} className={buttonVariants({ variant: 'on-dark', className: 'h-[50px] px-[22px]' })}>
              How it works
            </Link>
          </div>
        </div>
        <div aria-hidden className="relative h-[230px] min-w-0">
          <div className="absolute bottom-[22px] left-[12%] h-[30px] w-[64%] rounded-[3px] bg-shelf" />
          <div className="absolute bottom-[52px] left-[16%] h-[26px] w-[58%] rounded-[3px] bg-[#c8553d]" />
          <div className="absolute bottom-[78px] left-[10%] h-[34px] w-[66%] rounded-[3px] bg-[#f4ebd9]" />
          <div className="absolute right-[6%] bottom-[22px] h-[176px] w-[118px] rounded-[2px_5px_5px_2px] bg-[#2e5e4e] px-3.5 py-4 font-serif text-[17px] leading-[1.15] font-semibold text-[#efe7d3] shadow-[inset_6px_0_0_rgba(0,0,0,0.2)]">
            Your book here
          </div>
        </div>
      </div>
    </section>
  );
}

/** Phones: the print-on-demand teaser after the shelves. */
function PrintTeaser() {
  return (
    <section
      aria-labelledby="print-teaser"
      className="mx-4 mt-7 flex flex-col gap-2 rounded-[14px] border border-[#f0d49a] bg-marigold-soft p-[18px] lg:hidden"
    >
      <span className="inline-flex h-6 items-center self-start rounded-md bg-[#fff1d6] px-2 text-xs font-bold text-marigold-ink">
        Print on demand
      </span>
      <h2 id="print-teaser" className="font-serif text-[21px] font-semibold">
        Print your own book, from one copy
      </h2>
      <p className="text-[15px] text-ink-2">Choose pages, size and binding and see the price straight away.</p>
      <Link href={`${PRINT_HREF}#price`} className={buttonVariants({ variant: 'dark', className: 'mt-1 self-start' })}>
        Work out a price
      </Link>
    </section>
  );
}

/**
 * The promises band: cash on delivery, delivery across Pakistan, returns and WhatsApp help. Each states only what the
 * store has set: the free-delivery threshold from the delivery rates, the returns period and hours from the store's
 * details, the number from the configuration. Returns shows only once the policy page is published.
 */
function Promises({
  whatsapp,
  settings,
  free,
  returns,
}: {
  whatsapp: string | null;
  settings: StoreSettings;
  free: { overPaisa: number; everywhere: boolean } | null;
  returns: boolean;
}) {
  return (
    <section aria-label="Buying from Readers Planet" className="mt-7 border-y border-line bg-soft lg:mt-[72px]">
      <ul className="mx-auto grid max-w-[1280px] grid-cols-2 gap-x-4 gap-y-[18px] px-4 py-6 lg:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] lg:gap-7 lg:px-8 lg:py-10">
        <Assurance icon={BanknoteIcon} title="Cash on delivery">
          Pay when your books arrive.
          <span className="hidden lg:inline"> We call or WhatsApp to confirm before we ship.</span>
        </Assurance>
        <Assurance icon={TruckIcon} title={<Responsive phone="Across Pakistan" desktop="Delivery across Pakistan" />}>
          <span className="hidden lg:inline">Fee shown by city at checkout. </span>
          {free ? (
            <>
              Free delivery over {formatPKR(free.overPaisa)}
              {free.everywhere ? '' : ' in some cities'}.
            </>
          ) : (
            <span className="lg:hidden">Fee shown by city at checkout.</span>
          )}
        </Assurance>
        {returns && settings.returnDays != null && (
          <Assurance
            icon={Undo2Icon}
            title={<Responsive phone="Returns" desktop={`${settings.returnDays}-day returns`} />}
          >
            <span className="lg:hidden">Within {settings.returnDays} days. </span>
            <Link href={helpHref('returns')} className="underline underline-offset-2">
              Returns and refunds
            </Link>
          </Assurance>
        )}
        {whatsapp && (
          <Assurance icon={MessageSquareIcon} title={<Responsive phone="WhatsApp help" desktop="Help on WhatsApp" />}>
            {formatPakistaniMobile(whatsapp)}
            {settings.supportHours && `, ${settings.supportHours}`}.
            <span className="hidden lg:inline"> Ask about any book or order.</span>
          </Assurance>
        )}
      </ul>
    </section>
  );
}

function Responsive({ phone, desktop }: { phone: string; desktop: string }) {
  return (
    <>
      <span className="lg:hidden">{phone}</span>
      <span className="hidden lg:inline">{desktop}</span>
    </>
  );
}

function Assurance({ icon: Icon, title, children }: { icon: LucideIcon; title: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <Icon aria-hidden className="hidden size-7 shrink-0 lg:block" strokeWidth={1.7} />
      <div className="flex flex-col gap-1">
        <strong className="lg:font-semibold">{title}</strong>
        <span className="text-[13px] text-ink-3 lg:text-sm">{children}</span>
      </div>
    </li>
  );
}
