import { MAX_CATEGORY_LEVELS } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingView } from '@/components/store/listing/listing-view';
import { getListingWorks, getNavCategories, orNotFound } from '@/lib/api';
import { contentsOf } from '@/lib/contents';
import { listingHref, listingMetadata, listingQuery, readListing, type SearchParams } from '@/lib/listing';
import { CATEGORIES_HREF, categoryHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';

type Props = { params: Promise<{ path: string[] }>; searchParams: Promise<SearchParams> };

/** Category path segments, the same rule as the API's: anything else can't be a category. */
const SEGMENT = /^[a-z0-9-]+$/;

/** The category's listing (memoized per request, so metadata and page share one API call). 404 when unknown. */
async function load({ params, searchParams }: Props) {
  const { path: segments } = await params;
  if (segments.length > MAX_CATEGORY_LEVELS || !segments.every((s) => SEGMENT.test(s))) notFound();
  const path = segments.join('/');
  const listing = readListing(await searchParams);
  // A category staff renamed or moved: its old address redirects to the new one for good, page and filters kept.
  const data = await orNotFound(getListingWorks(listingQuery(listing, path), listing.upto), (now) =>
    listingHref(categoryHref(now), listing),
  );
  if (!data.category) notFound();
  return { path, listing, data, category: data.category };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { path, listing, category } = await load(props);
  return listingMetadata(siteUrl(), {
    title: category.name,
    description: `${category.name} books at Readers Planet. Order online and pay cash on delivery in Pakistan.`,
    path: categoryHref(path),
    listing,
    allowIndexing: process.env.ALLOW_INDEXING === 'true',
  });
}

export default async function CategoryPage(props: Props) {
  // The tree is the menu's, already asked for by the layout: it has the shelves around this one.
  const [{ path, listing, data, category }, departments] = await Promise.all([load(props), getNavCategories()]);
  const trail = [
    { name: 'Home', path: '/' },
    ...category.breadcrumb.map((c) => ({ name: c.name, path: categoryHref(c.path) })),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), trail)) }}
      />
      <ListingView
        basePath={categoryHref(path)}
        title={category.name}
        topic={`I’m looking for a book in ${category.name}`}
        seeAllHref={`${CATEGORIES_HREF}#${path.split('/')[0]}`}
        titleUr={category.nameUr}
        trail={trail}
        listing={listing}
        data={data}
        book={{ path, contents: contentsOf(departments, category) }}
      />
    </>
  );
}
