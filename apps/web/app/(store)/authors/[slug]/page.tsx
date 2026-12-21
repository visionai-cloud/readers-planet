import { SLUG_PATTERN } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { ListingView } from '@/components/store/listing/listing-view';
import { formatPKR } from '@rp/shared';
import { ReadMore } from '@/components/store/book/read-more';
import { getContributor, getListingWorks, getWorks, optional, orNotFound } from '@/lib/api';
import { languageName } from '@/lib/edition';
import {
  hasFilters,
  listingHref,
  listingMetadata,
  listingQuery,
  quickFilters,
  readListing,
  type SearchParams,
} from '@/lib/listing';
import { fallbackCover } from '@/lib/covers';
import { authorHref, bookHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';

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
const plural = (n: number, one: string, many: string) => `${count.format(n)} ${n === 1 ? one : many}`;

export default async function AuthorPage(props: Props) {
  const { slug, listing, author, data, facets } = await load(props);
  const trail = [
    { name: 'Home', path: '/' },
    { name: author.name, path: authorHref(slug) },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), trail)) }}
      />
      <BackBar title="Author" backHref="/" backLabel="the shop" />
      <ListingView
        basePath={authorHref(slug)}
        phoneTrail={[]}
        badge={<Initials name={author.name} slug={slug} />}
        title={author.name}
        topic={`I’m looking for a book by ${author.name}`}
        titleUr={author.nameUr}
        trail={trail}
        listing={listing}
        data={data}
        nav={{ items: [] }}
        summary={`${plural(author.workCount, 'book', 'books')} · ${plural(author.editionCount, 'edition', 'editions')}`}
        quickFilters={quickFilters(authorHref(slug), listing, facets, author.workCount)}
        intro={
          (author.bio || author.series.length > 0) && (
            <div className="mt-3 flex max-w-3xl flex-col gap-4">
              {author.bio && (
                <ReadMore lines={3}>
                  <p className="whitespace-pre-line">{author.bio}</p>
                </ReadMore>
              )}
              {author.series.map((s) => (
                <section key={s.slug} aria-labelledby={`series-${s.slug}`}>
                  <h2 id={`series-${s.slug}`} className="pb-2 font-serif text-xl font-semibold">
                    {s.name}: series in order
                  </h2>
                  <ol className="-mx-4 flex flex-col border-y border-line bg-surface lg:mx-0 lg:rounded-xl lg:border">
                    {s.works.map((w) => (
                      <li key={w.slug} className="border-b border-line last:border-b-0">
                        <Link
                          href={bookHref(w.slug)}
                          className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-soft"
                        >
                          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-soft text-sm font-bold tabular-nums">
                            {w.position}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="font-bold">
                              {w.title}
                              {w.titleUr && (
                                <span lang="ur" dir="rtl" className="ml-2 font-urdu text-sm font-medium">
                                  {w.titleUr}
                                </span>
                              )}
                            </span>
                            <span className="text-[13px] text-ink-3">{seriesLanguages(w.languages)}</span>
                          </span>
                          <span className="shrink-0 font-bold tabular-nums">{formatPKR(w.price.pricePaisa)}</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )
        }
      />
    </>
  );
}

/** A series book's languages: the edition shown, then the others (`Urdu · also in English`). */
function seriesLanguages([shown, ...others]: string[]): string {
  const first = shown ? languageName(shown) : '';
  return others.length ? `${first} · also in ${others.map(languageName).join(', ')}` : first;
}

/** The author's initials in a circle of their own colour (design: m-author.html); no photo is stored. */
function Initials({ name, slug }: { name: string; slug: string }) {
  const { bg, fg } = fallbackCover(slug);
  const letters = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .map((w) => w[0]!.toUpperCase());
  return (
    <span
      aria-hidden
      className="inline-flex size-[84px] shrink-0 items-center justify-center rounded-full font-serif text-[30px] font-bold lg:size-24"
      style={{ background: bg, color: fg }}
    >
      {(letters[0] ?? '') + (letters.length > 1 ? letters.at(-1) : '')}
    </span>
  );
}
