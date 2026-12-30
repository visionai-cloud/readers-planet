import type { Metadata } from 'next';
import { EmptyPage, EmptyText } from '@/components/store/empty/empty-page';
import { GapInShelf } from '@/components/store/empty/scenes';
import { ListingView } from '@/components/store/listing/listing-view';
import { NoResults } from '@/components/store/listing/no-results';
import { SearchBox } from '@/components/store/search-box';
import { getListingWorks, getWorks, optional, orNotFound } from '@/lib/api';
import { hasFilters, listingQuery, readListing, type SearchParams } from '@/lib/listing';
import { closestMatches } from '@/lib/suggest';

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
      <EmptyPage title="Search" drawing={<GapInShelf />} ownSearch>
        <EmptyText>
          Type at least 2 letters: a title, an author, a publisher or an ISBN. Urdu titles can be typed in Urdu or Roman
          Urdu.
        </EmptyText>
        <SearchBox large className="mt-5 max-w-[520px] lg:mt-[26px]" />
      </EmptyPage>
    );
  }

  const data = await orNotFound(getListingWorks(listingQuery(listing), listing.upto));

  // Nothing at all (no filter to blame): the closest matches from up to two shorter searches.
  if (data.total === 0 && !hasFilters(listing)) {
    const closest = await closestMatches(listing.q, (q) =>
      optional(getWorks({ q, pageSize: 4, facets: false }), 'a shorter search'),
    );
    return <NoResults q={listing.q} closest={closest} />;
  }

  return (
    <ListingView
      basePath="/search"
      title={`Results for “${listing.q}”`}
      search={listing.q}
      topic={`I’m looking for “${listing.q}”`}
      trail={trail}
      listing={listing}
      data={data}
      empty={{
        title: `No books match “${listing.q}”`,
        description: 'Check the spelling, or try the author’s name, the publisher or the ISBN.',
        action: { label: 'Browse all books', href: '/books' },
      }}
    />
  );
}
