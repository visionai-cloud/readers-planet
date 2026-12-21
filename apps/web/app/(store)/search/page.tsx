import type { Metadata } from 'next';
import { ListingView } from '@/components/store/listing/listing-view';
import { NoResults } from '@/components/store/listing/no-results';
import { getListingWorks, getWorks, optional, orNotFound } from '@/lib/api';
import { hasFilters, listingQuery, readListing, type SearchParams } from '@/lib/listing';
import { shorterSearches } from '@/lib/suggest';

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = readListing(await searchParams, { search: true });
  return {
    title: q ? `Search: ${q}` : 'Search',
    // Search results are never indexed (endless near-duplicate pages); their links may be followed once launched.
    robots: { index: false, follow: process.env.ALLOW_INDEXING === 'true' },
  };
}

/** Search results: the listing view with the search kept in every link, most relevant first. */
export default async function SearchPage({ searchParams }: Props) {
  const listing = readListing(await searchParams, { search: true });
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Search', path: '/search' },
  ];

  if (!listing.q) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3 px-4 py-12">
        <h1 className="font-serif text-3xl font-bold">Search</h1>
        <p className="text-lg text-ink-2">
          Type at least 2 letters in the search box above: a title, an author, a publisher or an ISBN. Urdu titles can
          be typed in Urdu or Roman Urdu.
        </p>
      </div>
    );
  }

  const data = await orNotFound(getListingWorks(listingQuery(listing), listing.upto));

  // Nothing at all (no filter to blame): the closest matches from up to two shorter searches, asked at once.
  if (data.total === 0 && !hasFilters(listing)) {
    const tries = shorterSearches(listing.q).slice(0, 4);
    const found = await Promise.all(
      tries.map((q) => optional(getWorks({ q, pageSize: 4, facets: false }), 'a shorter search')),
    );
    const closest = tries
      .map((q, i) => ({ q, total: found[i]?.total ?? 0, items: found[i]?.items ?? [] }))
      .filter((c) => c.total > 0)
      .slice(0, 2);
    return <NoResults q={listing.q} closest={closest} />;
  }

  return (
    <ListingView
      basePath="/search"
      title={`Results for “${listing.q}”`}
      topic={`I’m looking for “${listing.q}”`}
      trail={trail}
      listing={listing}
      data={data}
      nav={{ items: [] }}
      empty={{
        title: `No books match “${listing.q}”`,
        description: 'Check the spelling, or try the author’s name, the publisher or the ISBN.',
        action: { label: 'Browse all books', href: '/books' },
      }}
    />
  );
}
