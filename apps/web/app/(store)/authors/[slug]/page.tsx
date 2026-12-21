import { SLUG_PATTERN } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { ListingView } from '@/components/store/listing/listing-view';
import { getContributor, getListingWorks, orNotFound } from '@/lib/api';
import { listingHref, listingMetadata, listingQuery, readListing, type SearchParams } from '@/lib/listing';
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
  const author = await orNotFound(getContributor(slug), (now) => listingHref(authorHref(now), listing));
  const data = await orNotFound(books);
  return { slug, listing, author, data };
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

export default async function AuthorPage(props: Props) {
  const { slug, listing, author, data } = await load(props);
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
        intro={
          (author.bio || author.series.length > 0) && (
            <div className="mt-3 flex max-w-3xl flex-col gap-4">
              {author.bio && (
                <p className="leading-relaxed whitespace-pre-line text-ink-2 max-lg:line-clamp-3">{author.bio}</p>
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
                          <span className="min-w-0 flex-1 font-bold">
                            {w.title}
                            {w.titleUr && (
                              <span lang="ur" dir="rtl" className="ml-2 font-urdu text-sm font-medium">
                                {w.titleUr}
                              </span>
                            )}
                          </span>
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
