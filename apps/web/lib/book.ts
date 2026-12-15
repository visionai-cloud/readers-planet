import { paisaToRupees } from '@rp/shared';
import type { AvailabilityState, ContributorRole, WorkDetail } from '@rp/shared/catalog';
import { formatLabel, languageName } from './edition';
import { authorHref, bookHref } from './routes';

type Edition = WorkDetail['editions'][number];
type Person = { slug: string; name: string };

/** The edition a book page shows: the one in `?edition=`, else the first (buyable, default, cheapest). */
export const pickEdition = (work: WorkDetail, editionId: string | undefined): Edition =>
  work.editions.find((e) => e.id === editionId) ?? work.editions[0]!;

const OTHER_ROLES: [Exclude<ContributorRole, 'AUTHOR'>, string][] = [
  ['TRANSLATOR', 'Translated by'],
  ['EDITOR', 'Edited by'],
  ['ILLUSTRATOR', 'Illustrated by'],
  ['COMPILER', 'Compiled by'],
  ['FOREWORD', 'Foreword by'],
];

/**
 * Who made this edition: the authors, then the other roles in a fixed order ("Translated by …"). Work and edition
 * credits are combined (a translator is usually credited on the edition), each person once per role.
 */
export function credits(work: WorkDetail, edition: Edition) {
  const all = [...work.contributors, ...edition.contributors];
  const withRole = (role: ContributorRole): Person[] => {
    const seen = new Set<string>();
    return all
      .filter((c) => c.role === role && !seen.has(c.slug) && seen.add(c.slug))
      .map(({ slug, name }) => ({ slug, name }));
  };
  return {
    authors: withRole('AUTHOR'),
    others: OTHER_ROLES.map(([role, label]) => ({ label, people: withRole(role) })).filter((r) => r.people.length > 0),
  };
}

// Calendar dates, so UTC: no time zone moves them a day.
const longDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const count = new Intl.NumberFormat('en');

/** The details table of an edition, only the rows the catalog has, in a fixed order. */
export function editionDetails(e: Edition): [string, string][] {
  const rows: [string, string | null][] = [
    ['Format', formatLabel(e.format)],
    ['Language', languageName(e.languageCode)],
    ['Publisher', e.publisher?.name ?? null],
    ['Edition', e.editionStatement],
    ['Published', e.publishedOn ? longDate.format(new Date(e.publishedOn)) : null],
    ['Pages', e.pages != null ? count.format(e.pages) : null],
    ['ISBN-13', e.isbn13],
    ['Size', e.widthMm != null && e.heightMm != null ? `${e.widthMm} × ${e.heightMm} mm` : null],
    ['Weight', e.weightGrams != null ? `${count.format(e.weightGrams)} g` : null],
  ];
  return rows.filter((r): r is [string, string] => r[1] != null && r[1] !== '');
}

const SCHEMA_AVAILABILITY: Record<AvailabilityState, string> = {
  in_stock: 'https://schema.org/InStock',
  on_order: 'https://schema.org/BackOrder',
  preorder: 'https://schema.org/PreOrder',
  out_of_stock: 'https://schema.org/OutOfStock',
  unavailable: 'https://schema.org/Discontinued',
};

const SCHEMA_FORMAT: Partial<Record<Edition['format'], string>> = {
  PAPERBACK: 'https://schema.org/Paperback',
  HARDCOVER: 'https://schema.org/Hardcover',
};

/**
 * schema.org data for a book page: a Book that is also a Product, with the shown edition's offer (price in PKR,
 * stock), so search engines can show price and availability. Absent catalog fields are left out, never invented.
 */
export function bookJsonLd(origin: string, work: WorkDetail, e: Edition, coverUrl: string | null) {
  const url = new URL(bookHref(work.slug), origin).toString();
  const { authors } = credits(work, e);
  const format = SCHEMA_FORMAT[e.format];
  return {
    '@context': 'https://schema.org',
    '@type': ['Book', 'Product'],
    name: work.title,
    url,
    ...(work.description ? { description: work.description } : {}),
    ...(coverUrl ? { image: coverUrl } : {}),
    author: authors.map((a) => ({
      '@type': 'Person',
      name: a.name,
      url: new URL(authorHref(a.slug), origin).toString(),
    })),
    inLanguage: e.languageCode,
    ...(format ? { bookFormat: format } : {}),
    ...(e.pages != null ? { numberOfPages: e.pages } : {}),
    ...(e.isbn13 ? { isbn: e.isbn13, gtin13: e.isbn13 } : {}),
    ...(e.publisher ? { publisher: { '@type': 'Organization', name: e.publisher.name } } : {}),
    sku: e.id,
    offers: {
      '@type': 'Offer',
      url,
      price: paisaToRupees(e.price.pricePaisa),
      priceCurrency: 'PKR',
      availability: SCHEMA_AVAILABILITY[e.availability.state],
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
}

const RELATION_LABELS = { ADAPTATION: 'Adaptation', ABRIDGEMENT: 'Abridged edition' } as const;

/**
 * What a linked book is, for the "Other versions" list: "Urdu translation", "Adaptation, English",
 * "Abridged edition, English". The language is the linked book's first edition's.
 */
export function versionLabel(t: WorkDetail['translations'][number]): string {
  const language = t.editions[0] ? languageName(t.editions[0].languageCode) : null;
  if (t.relationType === 'ADAPTATION' || t.relationType === 'ABRIDGEMENT') {
    return [RELATION_LABELS[t.relationType], language].filter(Boolean).join(', ');
  }
  if (t.relationType === 'TRANSLATION') return language ? `${language} translation` : 'Translation';
  return language ?? 'Other version';
}

/**
 * A meta description: the book's own description on one line, cut at a word to at most `max` characters with "…"
 * (counted in code points, so an Urdu letter is never split), or `fallback` when there is none.
 */
export function metaDescription(text: string | null, fallback: string, max = 155): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return fallback;
  const chars = Array.from(flat);
  if (chars.length <= max) return flat;
  const cut = chars.slice(0, max - 1).join('');
  const atWord = cut.slice(0, cut.lastIndexOf(' ')).trimEnd();
  return (atWord.length > max / 2 ? atWord : cut).replace(/[\s.,;:!?،]+$/u, '') + '…';
}
