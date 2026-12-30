import { SLUG_PATTERN } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertButton } from '@/components/store/alerts/alert-button';
import { AuthorJacket } from '@/components/store/author/jacket';
import { SeriesShelf } from '@/components/store/author/series-shelf';
import { ReadersAlsoLike } from '@/components/store/readers-also-like';
import { BackBar } from '@/components/store/book/back-bar';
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
import {
  hasFilters,
  listingHref,
  listingMetadata,
  listingQuery,
  quickFilters,
  readListing,
  type SearchParams,
} from '@/lib/listing';
import { AUTHORS_HREF, authorHref } from '@/lib/routes';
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
 * An author's page: a book's dust jacket with their photo and "About the author", Follow and WhatsApp; each series they
 * write in, in reading order, with Buy the set; then all their books, narrowed by the language and In stock buttons and
 * sorted, without the category pages' filter column.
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

          <div className="mt-5 max-lg:-mx-1 lg:mt-8">
            <AuthorJacket
              name={author.name}
              nameUr={author.nameUr}
              photoPath={author.photoPath}
              line={authorLine(author)}
              bio={author.bio}
            >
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
            </AuthorJacket>
          </div>

          {author.series.map((s) => (
            <SeriesShelf key={s.slug} series={s} />
          ))}

          <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-3 lg:mt-[60px]">
            <h2
              id="all-books"
              className="mr-auto font-serif text-[23px] leading-tight font-[650] tracking-[-0.018em] lg:text-[32px]"
            >
              All books<span className="max-lg:hidden"> by {author.name}</span>
            </h2>
            {chips.length > 0 && (
              <nav
                aria-label="Quick filters"
                className="order-last -mx-4 w-[calc(100%+2rem)] lg:order-none lg:mx-0 lg:w-auto"
              >
                <ul className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
                  {chips.map((c) => (
                    <li key={c.label} className="shrink-0">
                      <Link
                        href={c.href}
                        aria-current={c.current ? 'page' : undefined}
                        className={cn(
                          'relative inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-[15px] font-semibold whitespace-nowrap',
                          c.current
                            ? 'border-brand bg-brand text-surface'
                            : 'border-line-strong/50 bg-soft hover:border-line-strong',
                        )}
                      >
                        {c.label}{' '}
                        <span className={cn('font-medium', !c.current && 'text-ink-3')}>{count.format(c.count)}</span>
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
