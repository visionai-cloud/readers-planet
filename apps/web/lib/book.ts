import type { WorkReviews } from '@rp/shared/reviews';
import { formatPKR, paisaToRupees } from '@rp/shared';
import type { Availability, AvailabilityState, ContributorRole, Price, WorkDetail } from '@rp/shared/catalog';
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
export function bookJsonLd(
  origin: string,
  work: WorkDetail,
  e: Edition,
  coverUrl: string | null,
  reviews?: WorkReviews | null,
) {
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
    // Only the shop's own published reviews (customers who bought the book), never Goodreads' ratings.
    ...(reviews && reviews.summary.count > 0 && reviews.summary.average != null
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: reviews.summary.average,
            reviewCount: reviews.summary.count,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.items.slice(0, 3).map((r) => ({
            '@type': 'Review',
            ...(r.title ? { name: r.title } : {}),
            ...(r.body ? { reviewBody: r.body } : {}),
            reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
            author: { '@type': 'Person', name: r.name },
            datePublished: r.date,
          })),
        }
      : {}),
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

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** A link to one edition of a book: the book's own address for the edition it shows first. */
export const editionHref = (work: { slug: string; editions: { id: string }[] }, id: string) =>
  id === work.editions[0]?.id ? bookHref(work.slug) : `${bookHref(work.slug)}?edition=${encodeURIComponent(id)}`;

/** One line of "Other editions" (phones) or "All editions and translations" (desktop). */
export interface EditionRow {
  id: string;
  href: string;
  current: boolean;
  /** "English, paperback", "Urdu translation, paperback". */
  label: string;
  /** A translation's Urdu title, shown beside its label. */
  titleUr: string | null;
  publisher: string | null;
  translator: string | null;
  year: string | null;
  price: Price;
  availability: Availability;
  /** What its thumbnail shows. */
  cover: { slug: string; title: string; titleUr: string | null; coverPath: string | null };
}

/**
 * Every edition of the book, then every edition of its translations and other versions, as the design groups them:
 * the same book in different languages, formats and from different publishers.
 */
export function editionRows(work: WorkDetail, current: Edition): EditionRow[] {
  const own = work.editions.map((e) => ({
    id: e.id,
    href: editionHref(work, e.id),
    current: e.id === current.id,
    label: `${languageName(e.languageCode)}, ${lower(formatLabel(e.format))}`,
    titleUr: null,
    publisher: e.publisher?.name ?? null,
    translator:
      [...e.contributors]
        .filter((c) => c.role === 'TRANSLATOR')
        .map((c) => c.name)
        .join(', ') || null,
    year: e.publishedOn?.slice(0, 4) ?? null,
    price: e.price,
    availability: e.availability,
    cover: { slug: work.slug, title: work.title, titleUr: e.titleAsPrintedUr, coverPath: e.coverPath },
  }));
  const linked = work.translations.flatMap((t) =>
    t.editions.map((e) => ({
      id: e.id,
      href: editionHref(t, e.id),
      current: false,
      label: `${versionLabel({ ...t, editions: [e] })}, ${lower(formatLabel(e.format))}`,
      titleUr: t.titleUr,
      publisher: e.publisher?.name ?? null,
      translator: null,
      year: null,
      price: e.price,
      availability: e.availability,
      cover: { slug: t.slug, title: t.title, titleUr: t.titleUr, coverPath: null },
    })),
  );
  return [...own, ...linked];
}

export interface Choice {
  label: string;
  note: string;
  href: string;
  current: boolean;
}

const STOCK_NOTE: Record<AvailabilityState, string> = {
  in_stock: 'in stock',
  on_order: 'on order',
  preorder: 'pre-order',
  out_of_stock: 'out of stock',
  unavailable: 'not available',
};
const cheapest = (prices: { price: Price }[]) => Math.min(...prices.map((p) => p.price.pricePaisa));
const unique = <T>(items: T[]) => [...new Set(items)];

/**
 * The desktop page's choices (design: Product.dc.html): the language (this book's, its original and translations),
 * the format in that language, and the publisher of that format. Each choice links to the edition that fits best,
 * keeping the other choices where it can (the editions come in order: buyable, default, cheapest).
 */
export function editionChoices(work: WorkDetail, edition: Edition) {
  const inLanguage = work.editions.filter((e) => e.languageCode === edition.languageCode);
  const inFormat = inLanguage.filter((e) => e.format === edition.format);

  const languages: Choice[] = [
    ...(work.original
      ? [
          {
            label: work.original.originalLanguage ? languageName(work.original.originalLanguage) : work.original.title,
            note: 'Original',
            href: bookHref(work.original.slug),
            current: false,
          },
        ]
      : []),
    ...unique(work.editions.map((e) => e.languageCode)).map((lang) => {
      const eds = work.editions.filter((e) => e.languageCode === lang);
      const best = eds.find((e) => e.format === edition.format) ?? eds[0]!;
      return {
        label: languageName(lang),
        note: work.original ? 'Translation' : lang === work.originalLanguage ? 'Original' : '',
        href: editionHref(work, best.id),
        current: lang === edition.languageCode,
      };
    }),
    ...work.translations
      .filter((t) => t.editions.length > 0)
      .map((t) => ({
        label: languageName(t.editions[0]!.languageCode),
        note: `${t.relationType === 'TRANSLATION' || t.relationType == null ? 'Translation' : versionLabel(t)}, from ${formatPKR(cheapest(t.editions))}`,
        href: bookHref(t.slug),
        current: false,
      })),
  ];

  const formats: Choice[] = unique(inLanguage.map((e) => e.format)).map((format) => {
    const eds = inLanguage.filter((e) => e.format === format);
    const best = eds.find((e) => e.publisher?.slug === edition.publisher?.slug) ?? eds[0]!;
    return {
      label: formatLabel(format),
      note:
        eds.length > 1
          ? `From ${formatPKR(cheapest(eds))}`
          : `${formatPKR(best.price.pricePaisa)}${best.availability.state === 'in_stock' ? '' : `, ${STOCK_NOTE[best.availability.state]}`}`,
      href: editionHref(work, best.id),
      current: format === edition.format,
    };
  });

  const publishers: Choice[] = inFormat.map((e) => ({
    label: [e.publisher?.name ?? 'Publisher not listed', e.editionStatement].filter(Boolean).join(', '),
    note: `${formatPKR(e.price.pricePaisa)}, ${STOCK_NOTE[e.availability.state]}`,
    href: editionHref(work, e.id),
    current: e.id === edition.id,
  }));

  return { languages, formats, publishers };
}
