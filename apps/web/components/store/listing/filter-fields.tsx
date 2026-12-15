import { paisaToRupees } from '@rp/shared';
import type { FacetValue, WorkList } from '@rp/shared/catalog';
import { formatLabel, languageName } from '@/lib/edition';
import type { Listing } from '@/lib/listing';
import { AVAILABILITY_LABELS } from '@/lib/stock';
import type { BookFormat } from '@rp/shared/catalog';

const count = new Intl.NumberFormat('en');

interface Option {
  value: string;
  label: string;
  count: number;
  checked: boolean;
}

/** A facet's options with their counts; ticked values stay listed even when no book matches them now. */
function options(facet: FacetValue[], selected: string[], label: (value: string) => string): Option[] {
  const byValue = new Map(facet.map((f) => [f.value, f]));
  const values = [...facet.map((f) => f.value), ...selected.filter((v) => !byValue.has(v))];
  return values.map((value) => ({
    value,
    label: byValue.get(value)?.label ?? label(value),
    count: byValue.get(value)?.count ?? 0,
    checked: selected.includes(value),
  }));
}

function Facet({ title, name, options }: { title: string; name: string; options: Option[] }) {
  if (options.length === 0) return null;
  return (
    <fieldset className="flex flex-col border-b border-line py-4">
      <legend className="float-left w-full pb-1.5 text-[15px] font-bold">{title}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] lg:min-h-9 lg:text-sm"
        >
          <input
            type="checkbox"
            name={name}
            value={o.value}
            defaultChecked={o.checked}
            className="size-5 shrink-0 accent-ink lg:size-[18px]"
          />
          <span className="min-w-0 flex-1">{o.label}</span>
          <span className="text-[13px] text-ink-3 tabular-nums">{count.format(o.count)}</span>
        </label>
      ))}
    </fieldset>
  );
}

const rupees = (paisa: number | undefined) => (paisa == null ? undefined : paisaToRupees(paisa));

/** Rupees, optionally with thousands commas or paisa; the browser stops the form and says so otherwise. */
const PRICE_PATTERN = '[0-9][0-9,]*(\\.[0-9]{1,2})?';

/**
 * The filters of a listing, for the desktop sidebar and the phone sheet. `idPrefix` keeps ids unique when both are on
 * the page. The current sort rides along as a hidden field.
 */
export function FilterFields({
  listing,
  facets,
  idPrefix,
}: {
  listing: Listing;
  facets: NonNullable<WorkList['facets']>;
  idPrefix: string;
}) {
  return (
    <>
      {listing.q && <input type="hidden" name="q" value={listing.q} />}
      {listing.sort && <input type="hidden" name="sort" value={listing.sort} />}
      <Facet
        title="Availability"
        name="availability"
        options={options(
          facets.availability,
          listing.availability,
          (v) => AVAILABILITY_LABELS[v as keyof typeof AVAILABILITY_LABELS] ?? v,
        )}
      />
      <Facet title="Language" name="language" options={options(facets.language, listing.language, languageName)} />
      <Facet
        title="Format"
        name="format"
        options={options(facets.format, listing.format, (v) => formatLabel(v as BookFormat))}
      />
      <Facet title="Publisher" name="publisher" options={options(facets.publisher, listing.publisher, (v) => v)} />
      <fieldset className="flex flex-col gap-2.5 py-4">
        <legend className="float-left w-full pb-1.5 text-[15px] font-bold">Price (Rs)</legend>
        <div className="flex items-center gap-2">
          <label htmlFor={`${idPrefix}-price-min`} className="sr-only">
            Lowest price in rupees
          </label>
          <input
            id={`${idPrefix}-price-min`}
            name="priceMin"
            inputMode="numeric"
            pattern={PRICE_PATTERN}
            title="Rupees, like 1500"
            autoComplete="off"
            placeholder="From"
            defaultValue={rupees(listing.priceMin)}
            className="h-11 w-full min-w-0 rounded-lg border-[1.5px] border-input bg-surface px-3 text-base placeholder:text-ink-3 lg:text-sm"
          />
          <span aria-hidden className="text-ink-3">
            to
          </span>
          <label htmlFor={`${idPrefix}-price-max`} className="sr-only">
            Highest price in rupees
          </label>
          <input
            id={`${idPrefix}-price-max`}
            name="priceMax"
            inputMode="numeric"
            pattern={PRICE_PATTERN}
            title="Rupees, like 1500"
            autoComplete="off"
            placeholder="To"
            defaultValue={rupees(listing.priceMax)}
            className="h-11 w-full min-w-0 rounded-lg border-[1.5px] border-input bg-surface px-3 text-base placeholder:text-ink-3 lg:text-sm"
          />
          <button
            type="submit"
            className="h-11 shrink-0 rounded-lg border-[1.5px] border-ink px-3.5 text-sm font-bold hover:bg-ink hover:text-paper"
          >
            Apply
          </button>
        </div>
      </fieldset>
    </>
  );
}
