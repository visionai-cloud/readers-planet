import { paisaToRupees } from '@rp/shared';
import { ChevronDownIcon } from 'lucide-react';
import { RATING_FILTERS, type FacetValue, type WorkList } from '@rp/shared/catalog';
import { formatLabel, languageName } from '@/lib/edition';
import Link from 'next/link';
import { priceBands, type Listing } from '@/lib/listing';
import { cn } from '@/lib/utils';
import { AVAILABILITY_LABELS } from '@/lib/stock';
import type { BookFormat } from '@rp/shared/catalog';

const count = new Intl.NumberFormat('en');

interface Option {
  value: string;
  label: string;
  /** None for a choice that narrows nothing (Any rating). */
  count?: number;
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

/** Options shown before "Show N more": the rest stay in the form, folded away. */
const SHOWN = 8;

function Choice({ o, name, type }: { o: Option; name: string; type: 'checkbox' | 'radio' }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] lg:min-h-9 lg:text-sm">
      <input
        type={type}
        name={name}
        value={o.value}
        defaultChecked={o.checked}
        className="size-5 shrink-0 accent-ink lg:size-[18px]"
      />
      <span className="min-w-0 flex-1">{o.label}</span>
      {o.count != null && <span className="text-[13px] text-ink-3 tabular-nums">{count.format(o.count)}</span>}
    </label>
  );
}

/**
 * One filter, folded open under its name (native details: no script needed). A long list shows its first few, ticked
 * ones first, and folds the rest under "Show N more". `single`: one choice (radio buttons), kept in its own order.
 */
function Facet({
  title,
  name,
  options,
  single = false,
}: {
  title: string;
  name: string;
  options: Option[];
  single?: boolean;
}) {
  if (options.length === 0) return null;
  const ordered = single ? options : [...options.filter((o) => o.checked), ...options.filter((o) => !o.checked)];
  const type = single ? 'radio' : 'checkbox';
  const shown = ordered.slice(0, SHOWN);
  const rest = ordered.slice(SHOWN);
  return (
    <details open className="group/facet border-b border-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          aria-hidden
          className="size-[18px] text-ink-3 transition-transform group-open/facet:rotate-180"
        />
      </summary>
      <fieldset className="flex flex-col pb-4">
        <legend className="sr-only">{title}</legend>
        {shown.map((o) => (
          <Choice key={o.value} o={o} name={name} type={type} />
        ))}
        {rest.length > 0 && (
          <details className="group/more">
            <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold underline underline-offset-2 group-open/more:hidden [&::-webkit-details-marker]:hidden">
              Show {rest.length} more
            </summary>
            {rest.map((o) => (
              <Choice key={o.value} o={o} name={name} type={type} />
            ))}
          </details>
        )}
      </fieldset>
    </details>
  );
}

const rupees = (paisa: number | undefined) => (paisa == null ? undefined : paisaToRupees(paisa));

/**
 * The Goodreads rating's choices: Any rating, then each step some book reaches (or the one picked), 4 stars and up
 * first. One choice: picking 4 stars and up replaces 3 and up. None at all when no book on the list has a rating.
 */
function ratingOptions(facet: FacetValue[], picked: number | undefined): Option[] {
  const steps = RATING_FILTERS.flatMap((n) => {
    const found = facet.find((f) => f.value === String(n))?.count ?? 0;
    return found > 0 || picked === n
      ? [{ value: String(n), label: `${n} stars and up`, count: found, checked: picked === n }]
      : [];
  });
  return steps.length ? [{ value: '', label: 'Any rating', checked: picked == null }, ...steps] : [];
}

/** Rupees, optionally with thousands commas or paisa; the browser stops the form and says so otherwise. */
const PRICE_PATTERN = '[0-9][0-9,]*(\\.[0-9]{1,2})?';

/**
 * The filters of a listing, for the desktop sidebar and the phone sheet. `idPrefix` keeps ids unique when both are on
 * the page. The current sort rides along as a hidden field.
 */
export function FilterFields({
  basePath,
  listing,
  facets,
  idPrefix,
}: {
  /** The listing's path, for the price shortcuts' links. */
  basePath: string;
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
      {/* None on an author's own page: the API lists no authors there. */}
      <Facet title="Author" name="authors" options={options(facets.author, listing.authors, (v) => v)} />
      <Facet title="Publisher" name="publisher" options={options(facets.publisher, listing.publisher, (v) => v)} />
      {/* The rating the cards show, typed in by staff. */}
      <Facet title="Goodreads rating" name="rating" single options={ratingOptions(facets.rating, listing.rating)} />
      <Facet
        title="Offers"
        name="sale"
        options={
          facets.onSale > 0 || listing.sale
            ? [{ value: 'true', label: 'On sale', count: facets.onSale, checked: !!listing.sale }]
            : []
        }
      />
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
        <ul className="flex flex-wrap gap-1.5">
          {priceBands(basePath, listing).map((b) => (
            <li key={b.label}>
              <Link
                href={b.href}
                aria-current={b.current ? 'true' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-3 text-[13px] font-semibold whitespace-nowrap lg:min-h-8',
                  b.current ? 'border-ink bg-ink text-paper' : 'border-input bg-surface hover:bg-soft',
                )}
              >
                {b.label}
              </Link>
            </li>
          ))}
        </ul>
      </fieldset>
    </>
  );
}
