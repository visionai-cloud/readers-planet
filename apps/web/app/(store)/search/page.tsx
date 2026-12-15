import type { Metadata } from 'next';
import { ListingView } from '@/components/store/listing/listing-view';
import { getSuggestions, getWorks, optional, orNotFound } from '@/lib/api';
import { listingQuery, readListing, type SearchParams } from '@/lib/listing';
import { authorHref } from '@/lib/routes';

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = readListing(await searchParams);
  return {
    title: q ? `Search: ${q}` : 'Search',
    // Search results are never indexed (endless near-duplicate pages); their links may be followed once launched.
    robots: { index: false, follow: process.env.ALLOW_INDEXING === 'true' },
  };
}

/** Search results: the listing view with the search kept in every link, most relevant first. */
export default async function SearchPage({ searchParams }: Props) {
  const listing = readListing(await searchParams);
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

  const [data, suggestions] = await Promise.all([
    orNotFound(getWorks(listingQuery(listing))),
    // Matching authors are a shortcut, not the results: the page works without them.
    optional(getSuggestions(listing.q), 'matching authors'),
  ]);

  return (
    <ListingView
      basePath="/search"
      title={`Results for “${listing.q}”`}
      trail={trail}
      listing={listing}
      data={data}
      nav={{
        items: (suggestions?.authors ?? []).map((a) => ({
          name: a.name,
          nameUr: a.nameUr,
          href: authorHref(a.slug),
          count: a.workCount,
        })),
      }}
      empty={{
        title: `No books match “${listing.q}”`,
        description: 'Check the spelling, or try the author’s name, the publisher or the ISBN.',
        action: { label: 'Browse all books', href: '/books' },
      }}
    />
  );
}
