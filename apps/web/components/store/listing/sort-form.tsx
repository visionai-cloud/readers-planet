import { listingHref, listingParams, type Listing } from '@/lib/listing';
import { ListingForm } from './listing-form';

const SORTS = [
  ['newest', 'Newest'],
  ['bestselling', 'Bestselling'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['title', 'Title A–Z'],
] as const;

/**
 * The sort menu. It carries the current filters as hidden fields, and applies as soon as a sort is picked. `prefixed`
 * (phones, design: m-category.html): each choice reads "Sort: …", since the label isn't shown.
 */
export function SortForm({
  action,
  listing,
  id,
  prefixed = false,
}: {
  action: string;
  listing: Listing;
  id: string;
  prefixed?: boolean;
}) {
  // Every filter rides along, from the same serialization as links; the select supplies the sort.
  const { sort: _, ...hidden } = listingParams(listing);
  return (
    <ListingForm
      stateKey={listingHref(action, listing)}
      action={action}
      className="flex flex-1 items-center gap-2.5 lg:flex-none"
    >
      {Object.entries(hidden).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <label htmlFor={id} className="text-[15px] max-lg:sr-only">
        Sort by
      </label>
      <select
        id={id}
        name="sort"
        defaultValue={listing.sort ?? (listing.q ? 'relevance' : 'newest')}
        className="h-12 w-full min-w-0 rounded-[10px] border-[1.5px] border-input bg-surface px-3 text-[15px] text-ink lg:h-11 lg:w-auto lg:rounded-lg"
      >
        {(listing.q ? [['relevance', 'Most relevant'] as const, ...SORTS] : SORTS).map(([value, label]) => (
          <option key={value} value={value}>
            {prefixed ? `Sort: ${label}` : label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="h-11 rounded-lg border-[1.5px] border-ink px-3 text-sm font-bold">
          Sort
        </button>
      </noscript>
    </ListingForm>
  );
}
