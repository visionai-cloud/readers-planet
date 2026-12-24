import { formatPKR } from '@rp/shared';
import type { ContributorProfile } from '@rp/shared/catalog';
import { SLUG_PATTERN } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertButton } from '@/components/store/alerts/alert-button';
import { AuthorAvatar } from '@/components/store/author-avatar';
import { ReadersAlsoLike } from '@/components/store/readers-also-like';
import { BackBar } from '@/components/store/book/back-bar';
import { ReadMore } from '@/components/store/book/read-more';
import { BookCover } from '@/components/store/book-cover';
import { BuySetButton } from '@/components/store/buy-set-button';
import { LinkPending } from '@/components/store/link-pending';
import { AppliedFilters } from '@/components/store/listing/applied-filters';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { ListingBooks } from '@/components/store/listing/listing-books';
import { ListingPendingProvider } from '@/components/store/listing/listing-pending';
import { SortForm } from '@/components/store/listing/sort-form';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import { buttonVariants } from '@/components/ui/button';
import { getAlsoLike, getContributor, getListingWorks, getWorks, optional, orNotFound } from '@/lib/api';
import { authorLine } from '@/lib/author';
import { formatLabel, languageName } from '@/lib/edition';
import {
  hasFilters,
  listingHref,
  listingMetadata,
  listingQuery,
  quickFilters,
  readListing,
  type SearchParams,
} from '@/lib/listing';
import { AUTHORS_HREF, authorHref, bookHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

/** The author and one page of their books (memoized, so metadata and page share the calls). 404 when unknown. */
async function load({ params, searchParams }: Props) {
  const { slug } = await params;
  if (slug.length > 120 || !SLUG_PATTERN.test(slug)) notFound();
  const listing = readListing(await searchParams);
  // Both asked at once, the author's answer read first: at an old address (staff gave the author a new one) it
  // redirects there for good, before the books' own 404 for that address can show the not-found page.
  const books = getListingWorks({ ...listingQuery(listing), author: slug }, listing.upto);
  books.catch(() => {});
  // The chips count every book of theirs: with a filter set, the counts come from one more, unfiltered, ask, made at
  // the same time.
  const counts = hasFilters(listing)
    ? optional(getWorks({ author: slug, pageSize: 1 }), 'the author’s book counts').then((r) => r?.facets ?? null)
    : null;
  const author = await orNotFound(getContributor(slug), (now) => listingHref(authorHref(now), listing));
  const data = await orNotFound(books);
  return { slug, listing, author, data, facets: counts ? await counts : data.facets };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { slug, listing, author } = await load(props);
  return listingMetadata(siteUrl(), {
    title: author.name,
    description: `Books by ${author.name} at Readers Planet. Order online and pay cash on delivery in Pakistan.`,
    path: authorHref(slug),
    listing,
    allowIndexing: process.env.ALLOW_INDEXING === 'true',
  });
}

const count = new Intl.NumberFormat('en');
const EMPTY = {
  title: 'None of their books are on sale now',
  description: 'Browse all books instead.',
  action: { label: 'All books', href: '/books' },
};

/**
 * An author's page (design: Author.dc.html, m-author.html): their photo, the line under their name, bio and WhatsApp;
 * each series they write in, in reading order, with Buy the set; then all their books, narrowed by the language and
 * In stock buttons and sorted, without the category pages' filter column.
 */
export default async function AuthorPage(props: Props) {
  const { slug, listing, author, data, facets } = await load(props);
  const basePath = authorHref(slug);
  const alsoLike = await optional(getAlsoLike(slug), `authors ${author.name}’s readers like`);
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Authors', path: AUTHORS_HREF },
    { name: author.name, path: basePath },
  ];
  const { whatsapp } = storeConfig();
  const topic = `I’m looking for a book by ${author.name}`;
  const chips = quickFilters(basePath, listing, facets, author.workCount);
  // A filter the buttons don't show (from an older link: a publisher, a price…) is listed, so it can be taken off.
  const otherFilters = hasFilters(listing) && !chips.some((c) => c.current);
  const total = data.total ?? 0;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), trail)) }}
      />
      <BackBar title="Author" backHref="/" backLabel="the shop" />
      <ListingPendingProvider>
        <WhatsAppTopic topic={topic} />
        <div className="mx-auto max-w-[1280px] px-4 pt-3 pb-4 lg:px-8 lg:pt-6">
          <Breadcrumbs trail={trail} phoneTrail={[]} />

          <div className="mt-4 grid grid-cols-[84px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 lg:mt-3 lg:grid-cols-[200px_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:gap-y-4">
            <AuthorAvatar
              name={author.name}
              slug={slug}
              photoPath={author.photoPath}
              sizes="(min-width: 1024px) 200px, 84px"
              eager
              className="size-[84px] text-[30px] lg:row-span-2 lg:size-[200px] lg:text-[64px]"
            />
            <div className="flex min-w-0 flex-col gap-1 lg:self-end lg:pt-4">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
                <h1 className="font-serif text-[28px] leading-tight font-bold tracking-tight text-balance break-words lg:text-[48px] lg:leading-[1.08]">
                  {author.name}
                </h1>
                {author.nameUr && (
                  <span lang="ur" dir="rtl" className="font-urdu text-xl text-ink-3 lg:text-3xl">
                    {author.nameUr}
                  </span>
                )}
              </div>
              <p className="text-[15px] text-ink-3">{authorLine(author)}</p>
            </div>
            <div className="col-span-2 flex max-w-3xl flex-col gap-4 lg:col-span-1 lg:col-start-2">
              {author.bio && (
                <ReadMore lines={3}>
                  <p className="whitespace-pre-line">{author.bio}</p>
                </ReadMore>
              )}
              <div className="flex flex-wrap items-start gap-3">
                {/* Design: Author.dc.html's Follow; the alert is in the account (Wishlist and alerts). */}
                <AlertButton
                  target={{ kind: 'NEW_BOOKS', authorSlug: slug }}
                  label="Follow: tell me about new books"
                  setLabel="Following: we’ll tell you about new books"
                  look="primary"
                />
                {/* Desktop; phones have the WhatsApp button with this topic. */}
                {whatsapp && (
                  <a
                    href={whatsappHref(whatsapp, whatsappText(topic))}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(buttonVariants({ variant: 'outline' }), 'max-lg:hidden')}
                  >
                    Ask about {author.name}’s books on WhatsApp
                    <span className="sr-only"> (opens WhatsApp)</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          {author.series.map((s) => (
            <SeriesCard key={s.slug} series={s} />
          ))}

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3 lg:mt-10">
            <h2 id="all-books" className="mr-auto font-serif text-[22px] leading-tight font-bold lg:text-[30px]">
              All books<span className="max-lg:hidden"> by {author.name}</span>
            </h2>
            {chips.length > 0 && (
              <nav
                aria-label="Quick filters"
                className="order-last -mx-4 w-[calc(100%+2rem)] lg:order-none lg:mx-0 lg:w-auto"
              >
                <ul className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:gap-0 lg:overflow-hidden lg:rounded-lg lg:border lg:border-line-strong lg:px-0 [&::-webkit-scrollbar]:hidden">
                  {chips.map((c) => (
                    <li key={c.label} className="shrink-0 lg:border-l lg:border-line-strong lg:first:border-l-0">
                      <Link
                        href={c.href}
                        aria-current={c.current ? 'page' : undefined}
                        className={cn(
                          // Desktop: one joined group that clips its corners, so the focus ring is drawn inside.
                          'relative inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap lg:min-h-10 lg:rounded-none lg:border-0 lg:outline-offset-[-3px]',
                          c.current ? 'border-ink bg-ink text-paper' : 'border-input bg-surface hover:bg-soft',
                        )}
                      >
                        {c.label}{' '}
                        <span className={cn('font-medium', c.current ? 'text-paper/80' : 'text-ink-3')}>
                          {count.format(c.count)}
                        </span>
                        <LinkPending />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <div className="w-44 lg:hidden">
              <SortForm action={basePath} listing={listing} id="sort-phone" prefixed />
            </div>
            <div className="hidden lg:block">
              <SortForm action={basePath} listing={listing} id="sort-desktop" />
            </div>
          </div>
          {otherFilters && (
            <div className="mt-3">
              <AppliedFilters basePath={basePath} listing={listing} facets={data.facets} />
            </div>
          )}
          <p aria-live="polite" className="sr-only">
            {count.format(total)} {total === 1 ? 'book' : 'books'} shown
          </p>

          <section aria-labelledby="all-books" className="mt-6">
            <ListingBooks basePath={basePath} listing={listing} data={data} empty={EMPTY} />
          </section>
        </div>
      </ListingPendingProvider>
      <ReadersAlsoLike authors={alsoLike?.authors ?? []} />
    </>
  );
}

/** A series the author writes in, in reading order (design: Author.dc.html), with Buy the set. */
function SeriesCard({ series: s }: { series: ContributorProfile['series'][number] }) {
  const orderable = s.works.filter((w) => w.edition.availability.canBuy);
  return (
    <section
      aria-labelledby={`series-${s.slug}`}
      className="-mx-4 mt-8 border-y border-line bg-surface px-4 py-5 lg:mx-0 lg:rounded-xl lg:border lg:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={`series-${s.slug}`} className="font-serif text-xl leading-tight font-semibold text-balance lg:text-2xl">
          {s.name} series, in reading order
        </h2>
        {s.works.length > 1 && (
          <BuySetButton
            series={s.name}
            editionIds={orderable.map((w) => w.edition.id)}
            unavailable={s.works.length - orderable.length}
          />
        )}
      </div>
      <ol className="mt-4 grid gap-3 lg:grid-cols-2">
        {s.works.map((w) => (
          <li key={w.slug}>
            <Link
              href={bookHref(w.slug)}
              className="relative flex min-h-[84px] items-center gap-3 rounded-lg border border-line bg-paper p-3 hover:border-ink"
            >
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-paper tabular-nums">
                {w.position}
              </span>
              <span className="w-12 shrink-0">
                <BookCover
                  slug={w.slug}
                  title={w.title}
                  titleUr={w.titleUr}
                  coverPath={w.edition.coverPath}
                  sizes="48px"
                />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="font-serif text-[17px] leading-snug font-semibold">
                  {w.title}
                  {w.titleUr && (
                    <span lang="ur" dir="rtl" className="ml-2 font-urdu text-sm font-medium">
                      {w.titleUr}
                    </span>
                  )}
                </span>
                <span className="text-[13px] text-ink-3">{seriesDetail(w)}</span>
                <span className="font-bold tabular-nums">{formatPKR(w.price.pricePaisa)}</span>
              </span>
              <LinkPending />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** `Book 1 · Urdu, paperback · also in English`: its place, the edition shown, and the book's other languages. */
function seriesDetail(w: ContributorProfile['series'][number]['works'][number]): string {
  const [shown, ...others] = w.languages;
  return [
    `Book ${w.position}`,
    `${languageName(shown ?? w.languageCode)}, ${formatLabel(w.edition.format).toLowerCase()}`,
    others.length ? `also in ${others.map(languageName).join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
