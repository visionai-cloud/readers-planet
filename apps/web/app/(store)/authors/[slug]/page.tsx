import { SLUG_PATTERN } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ListingView } from '@/components/store/listing/listing-view';
import { getContributor, getWorks, orNotFound } from '@/lib/api';
import { listingHref, listingMetadata, listingQuery, readListing, type SearchParams } from '@/lib/listing';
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
  const books = getWorks({ ...listingQuery(listing), author: slug });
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
      <ListingView
        basePath={authorHref(slug)}
        title={author.name}
        titleUr={author.nameUr}
        trail={trail}
        listing={listing}
        data={data}
        nav={{ items: [] }}
        intro={
          (author.bio || author.series.length > 0) && (
            <div className="mt-3 flex max-w-3xl flex-col gap-4">
              {author.bio && <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink-2">{author.bio}</p>}
              {author.series.map((s) => (
                <section key={s.slug} aria-labelledby={`series-${s.slug}`}>
                  <h2 id={`series-${s.slug}`} className="text-[15px] font-bold">
                    {s.name}, in reading order
                  </h2>
                  <ol className="mt-1 flex flex-col">
                    {s.works.map((w) => (
                      <li key={w.slug} className="flex min-h-9 items-baseline gap-2 text-[15px]">
                        <span className="w-6 shrink-0 text-ink-3 tabular-nums">{w.position}.</span>
                        <Link href={bookHref(w.slug)} className="underline-offset-2 hover:underline">
                          {w.title}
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
