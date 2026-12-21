import type { Metadata } from 'next';
import { ListingView } from '@/components/store/listing/listing-view';
import { getNavCategories, getListingWorks, orNotFound } from '@/lib/api';
import { listingMetadata, listingQuery, readListing, type SearchParams } from '@/lib/listing';
import { categoryHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';

type Props = { searchParams: Promise<SearchParams> };

const TITLE = 'All books';
const TRAIL = [
  { name: 'Home', path: '/' },
  { name: TITLE, path: '/books' },
];

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return listingMetadata(siteUrl(), {
    title: TITLE,
    description:
      'Every book at Readers Planet, in English and Urdu. Order online and pay cash on delivery in Pakistan.',
    path: '/books',
    listing: readListing(await searchParams),
    allowIndexing: process.env.ALLOW_INDEXING === 'true',
  });
}

/** Every visible book, with filters: where the homepage shelves' "View all" links go. */
export default async function BooksPage({ searchParams }: Props) {
  const listing = readListing(await searchParams);
  const [data, categories] = await Promise.all([
    orNotFound(getListingWorks(listingQuery(listing), listing.upto)),
    getNavCategories(),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), TRAIL)) }}
      />
      <ListingView
        basePath="/books"
        title={listing.sale ? 'High discounts' : TITLE}
        trail={TRAIL}
        listing={listing}
        data={data}
        nav={{
          items: categories.map((c) => ({
            name: c.name,
            nameUr: c.nameUr,
            href: categoryHref(c.path),
            count: c.workCount,
          })),
        }}
      />
    </>
  );
}
