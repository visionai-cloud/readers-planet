import { listingHref, type Listing } from '@/lib/listing';
import { ListingForm } from './listing-form';

const SORTS = [
  ['newest', 'Newest'],
  ['bestselling', 'Bestselling'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['title', 'Title A–Z'],
] as const;

const rupees = (paisa: number | undefined) => (paisa == null ? undefined : String(paisa / 100));

/** The sort menu. It carries the current filters as hidden fields, and applies as soon as a sort is picked. */
export function SortForm({ action, listing, id }: { action: string; listing: Listing; id: string }) {
  const hidden: [string, string | undefined][] = [
    ['language', listing.language.join(',')],
    ['format', listing.format.join(',')],
    ['availability', listing.availability.join(',')],
    ['publisher', listing.publisher.join(',')],
    ['priceMin', rupees(listing.priceMin)],
    ['priceMax', rupees(listing.priceMax)],
  ];
  return (
    <ListingForm
      key={listingHref(action, listing)}
      action={action}
      className="flex flex-1 items-center gap-2.5 lg:flex-none"
    >
      {hidden.map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <label htmlFor={id} className="text-[15px] max-lg:sr-only">
        Sort by
      </label>
      <select
        id={id}
        name="sort"
        defaultValue={listing.sort ?? 'newest'}
        className="h-12 w-full min-w-0 rounded-[10px] border-[1.5px] border-input bg-surface px-3 text-[15px] text-ink lg:h-11 lg:w-auto lg:rounded-lg"
      >
        {SORTS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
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
