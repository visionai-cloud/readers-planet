import { formatPKR } from '@rp/shared';
import type { BookFormat, WorkList } from '@rp/shared/catalog';
import { XIcon } from 'lucide-react';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { formatLabel, languageName } from '@/lib/edition';
import { listingHref, withoutFilters, withoutValue, type Listing } from '@/lib/listing';
import { AVAILABILITY_LABELS } from '@/lib/stock';

/** The filters in force, each a link that removes it, and Clear all. Nothing when no filter is set. */
export function AppliedFilters({
  basePath,
  listing,
  facets,
  clearAll = true,
}: {
  basePath: string;
  listing: Listing;
  facets: WorkList['facets'];
  /** Off where the page has its own Clear all in view (the desktop sidebar). */
  clearAll?: boolean;
}) {
  const publisherName = new Map(facets?.publisher.map((p) => [p.value, p.label ?? p.value]));
  const authorName = new Map(facets?.author.map((a) => [a.value, a.label ?? a.value]));
  const chips: { label: string; href: string }[] = [
    ...(listing.sale ? [{ label: 'On sale', href: listingHref(basePath, withoutValue(listing, 'sale')) }] : []),
    ...listing.availability.map((v) => ({
      label: AVAILABILITY_LABELS[v],
      href: listingHref(basePath, withoutValue(listing, 'availability', v)),
    })),
    ...listing.language.map((v) => ({
      label: languageName(v),
      href: listingHref(basePath, withoutValue(listing, 'language', v)),
    })),
    ...listing.format.map((v) => ({
      label: formatLabel(v as BookFormat),
      href: listingHref(basePath, withoutValue(listing, 'format', v)),
    })),
    ...listing.authors.map((v) => ({
      label: authorName.get(v) ?? v,
      href: listingHref(basePath, withoutValue(listing, 'authors', v)),
    })),
    ...listing.publisher.map((v) => ({
      label: publisherName.get(v) ?? v,
      href: listingHref(basePath, withoutValue(listing, 'publisher', v)),
    })),
    ...(listing.rating != null
      ? [
          {
            label: `Goodreads ${listing.rating} stars and up`,
            href: listingHref(basePath, withoutValue(listing, 'rating')),
          },
        ]
      : []),
    ...(listing.priceMin != null
      ? [
          {
            label: `From ${formatPKR(listing.priceMin)}`,
            href: listingHref(basePath, withoutValue(listing, 'priceMin')),
          },
        ]
      : []),
    ...(listing.priceMax != null
      ? [
          {
            label: `Up to ${formatPKR(listing.priceMax)}`,
            href: listingHref(basePath, withoutValue(listing, 'priceMax')),
          },
        ]
      : []),
  ];
  if (chips.length === 0) return null;

  return (
    <ul aria-label="Filters applied" className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <li key={c.href}>
          <Link
            href={c.href}
            scroll={false}
            className="relative inline-flex min-h-10 items-center gap-1.5 rounded-full bg-rose pr-3 pl-4 text-[14.5px] font-[650] text-brand-ink hover:bg-brand-light max-lg:min-h-11"
          >
            {c.label}
            <XIcon aria-hidden className="size-4" />
            <LinkPending />
            <span className="sr-only">, remove this filter</span>
          </Link>
        </li>
      ))}
      {clearAll && (
        <li>
          <Link
            href={listingHref(basePath, withoutFilters(listing))}
            scroll={false}
            className="relative inline-flex min-h-10 items-center px-2 text-sm font-semibold underline underline-offset-2"
          >
            Clear all
            <LinkPending />
          </Link>
        </li>
      )}
    </ul>
  );
}
