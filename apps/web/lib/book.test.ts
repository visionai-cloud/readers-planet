import type { WorkDetail } from '@rp/shared/catalog';
import type { WorkReviews } from '@rp/shared/reviews';
import { describe, expect, it } from 'vitest';
import {
  bookJsonLd,
  credits,
  editionChoices,
  editionDetails,
  editionRows,
  metaDescription,
  pickEdition,
  versionLabel,
} from './book';

type Edition = WorkDetail['editions'][number];
const edition = (over: Partial<Edition> = {}): Edition => ({
  id: 'e1',
  isbn13: '9780735211292',
  titleAsPrinted: 'Atomic Habits',
  titleAsPrintedUr: null,
  languageCode: 'en',
  format: 'PAPERBACK',
  publisher: { slug: 'sample-publisher-a', name: 'Sample Publisher A' },
  editionStatement: null,
  publishedOn: '2018-10-16',
  pages: 320,
  widthMm: 140,
  heightMm: 216,
  weightGrams: 380,
  coverPath: null,
  videoUrl: null,
  samplePages: [],
  isDefault: true,
  price: { pricePaisa: 109_500, wasPaisa: 146_000, percentOff: 25 },
  availability: { state: 'in_stock', canBuy: true },
  contributors: [],
  ...over,
});
const work = (over: Partial<WorkDetail> = {}): WorkDetail => ({
  slug: 'atomic-habits',
  title: 'Atomic Habits',
  titleUr: null,
  description: 'Small habits, big results.',
  rating: null,
  originalLanguage: 'en',
  contributors: [{ slug: 'james-clear', name: 'James Clear', role: 'AUTHOR' }],
  editions: [edition(), edition({ id: 'e2', isDefault: false, price: { pricePaisa: 89_500 } })],
  original: null,
  translations: [],
  categories: [],
  breadcrumb: [],
  series: [],
  ...over,
});

describe('pickEdition', () => {
  it('shows the edition asked for in the URL, or the first (buyable, default, cheapest) one', () => {
    expect(pickEdition(work(), 'e2').id).toBe('e2');
    expect(pickEdition(work(), undefined).id).toBe('e1');
    expect(pickEdition(work(), 'no-such-edition').id).toBe('e1');
  });
});

describe('credits', () => {
  it('lists the authors, then the other roles with their wording, work and edition credits together', () => {
    const w = work({
      contributors: [
        { slug: 'a', name: 'Author One', role: 'AUTHOR' },
        { slug: 'b', name: 'Author Two', role: 'AUTHOR' },
        { slug: 'f', name: 'Fore Word', role: 'FOREWORD' },
      ],
    });
    const e = edition({ contributors: [{ slug: 't', name: 'Trans Lator', role: 'TRANSLATOR' }] });
    expect(credits(w, e)).toEqual({
      authors: [
        { slug: 'a', name: 'Author One' },
        { slug: 'b', name: 'Author Two' },
      ],
      others: [
        { label: 'Translated by', people: [{ slug: 't', name: 'Trans Lator' }] },
        { label: 'Foreword by', people: [{ slug: 'f', name: 'Fore Word' }] },
      ],
    });
  });

  it('names a person once per role, even when credited on the work and the edition', () => {
    const w = work({ contributors: [{ slug: 'a', name: 'A', role: 'AUTHOR' }] });
    expect(credits(w, edition({ contributors: [{ slug: 'a', name: 'A', role: 'AUTHOR' }] })).authors).toHaveLength(1);
  });
});

describe('editionDetails', () => {
  it('lists the details that are known, in a fixed order', () => {
    expect(editionDetails(edition({ editionStatement: '2nd edition' }))).toEqual([
      ['Format', 'Paperback'],
      ['Language', 'English'],
      ['Publisher', 'Sample Publisher A'],
      ['Edition', '2nd edition'],
      ['Published', '16 October 2018'],
      ['Pages', '320'],
      ['ISBN-13', '9780735211292'],
      ['Size', '140 × 216 mm'],
      ['Weight', '380 g'],
    ]);
  });

  it('leaves out what the catalog does not have, rather than showing blanks', () => {
    const bare = edition({
      isbn13: null,
      publisher: null,
      publishedOn: null,
      pages: null,
      widthMm: null,
      weightGrams: null,
    });
    expect(editionDetails(bare)).toEqual([
      ['Format', 'Paperback'],
      ['Language', 'English'],
    ]);
  });
});

describe('bookJsonLd', () => {
  const origin = 'https://readersplanet.pk';

  it('describes the book and its offer: price in PKR, stock, ISBN, authors', () => {
    expect(bookJsonLd(origin, work(), edition(), null)).toEqual({
      '@context': 'https://schema.org',
      '@type': ['Book', 'Product'],
      name: 'Atomic Habits',
      url: 'https://readersplanet.pk/books/atomic-habits',
      description: 'Small habits, big results.',
      author: [{ '@type': 'Person', name: 'James Clear', url: 'https://readersplanet.pk/authors/james-clear' }],
      inLanguage: 'en',
      bookFormat: 'https://schema.org/Paperback',
      numberOfPages: 320,
      isbn: '9780735211292',
      gtin13: '9780735211292',
      publisher: { '@type': 'Organization', name: 'Sample Publisher A' },
      sku: 'e1',
      offers: {
        '@type': 'Offer',
        url: 'https://readersplanet.pk/books/atomic-habits',
        price: '1095',
        priceCurrency: 'PKR',
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
      },
    });
  });

  it('maps each stock state to schema.org, and adds the cover when there is one', () => {
    const states = {
      on_order: 'https://schema.org/BackOrder',
      preorder: 'https://schema.org/PreOrder',
      out_of_stock: 'https://schema.org/OutOfStock',
      unavailable: 'https://schema.org/Discontinued',
    } as const;
    for (const [state, url] of Object.entries(states)) {
      const e = edition({ availability: { state: state as keyof typeof states, canBuy: false } });
      expect(bookJsonLd(origin, work(), e, null).offers.availability).toBe(url);
    }
    expect(bookJsonLd(origin, work(), edition(), 'https://cdn.example/c.jpg')).toMatchObject({
      image: 'https://cdn.example/c.jpg',
    });
  });

  it('leaves out what an edition lacks (no ISBN, no publisher, an unspecified format)', () => {
    const ld = bookJsonLd(
      origin,
      work(),
      edition({ isbn13: null, publisher: null, format: 'OTHER', pages: null }),
      null,
    );
    for (const key of ['isbn', 'gtin13', 'publisher', 'bookFormat', 'numberOfPages'])
      expect(ld).not.toHaveProperty(key);
  });

  it("gives the stars from the shop's own published reviews, and some of them, only once there are any", () => {
    const reviews: WorkReviews = {
      summary: { count: 2, average: 4.5, stars: [1, 1, 0, 0, 0] },
      items: [
        {
          id: 'r1',
          rating: 5,
          title: 'Practical',
          body: 'Short chapters.',
          name: 'Ayesha',
          city: 'Lahore',
          edition: { format: 'PAPERBACK', languageCode: 'en' },
          date: '2026-12-20',
          reply: null,
        },
        {
          id: 'r2',
          rating: 4,
          title: null,
          body: null,
          name: 'Bilal',
          city: 'Karachi',
          edition: { format: 'PAPERBACK', languageCode: 'en' },
          date: '2026-12-18',
          reply: null,
        },
      ],
      sort: 'newest',
      page: 1,
      pageCount: 1,
    };
    expect(bookJsonLd(origin, work(), edition(), null, reviews)).toMatchObject({
      aggregateRating: { '@type': 'AggregateRating', ratingValue: 4.5, reviewCount: 2, bestRating: 5, worstRating: 1 },
      review: [
        {
          '@type': 'Review',
          name: 'Practical',
          reviewBody: 'Short chapters.',
          reviewRating: { '@type': 'Rating', ratingValue: 5, bestRating: 5, worstRating: 1 },
          author: { '@type': 'Person', name: 'Ayesha' },
          datePublished: '2026-12-20',
        },
        {
          '@type': 'Review',
          reviewRating: { '@type': 'Rating', ratingValue: 4, bestRating: 5, worstRating: 1 },
          author: { '@type': 'Person', name: 'Bilal' },
          datePublished: '2026-12-18',
        },
      ],
    });
    // None yet (or none asked for): no stars at all, never Goodreads'.
    const none: WorkReviews = { ...reviews, summary: { count: 0, average: null, stars: [0, 0, 0, 0, 0] }, items: [] };
    for (const ld of [bookJsonLd(origin, work(), edition(), null, none), bookJsonLd(origin, work(), edition(), null)]) {
      expect(ld).not.toHaveProperty('aggregateRating');
      expect(ld).not.toHaveProperty('review');
    }
  });
});

describe('versionLabel', () => {
  const linked = (relationType: WorkDetail['translations'][number]['relationType'], languageCode = 'ur') => ({
    slug: 'x',
    title: 'X',
    titleUr: null,
    originalLanguage: 'en',
    relationType,
    editions: [
      {
        id: 'e',
        format: 'PAPERBACK' as const,
        languageCode,
        publisher: null,
        price: { pricePaisa: 85_000 },
        availability: { state: 'in_stock' as const, canBuy: true },
      },
    ],
  });

  it('says what a linked book is: a translation into a language, an adaptation, an abridgement', () => {
    expect(versionLabel(linked('TRANSLATION'))).toBe('Urdu translation');
    expect(versionLabel(linked('ADAPTATION', 'en'))).toBe('Adaptation, English');
    expect(versionLabel(linked('ABRIDGEMENT', 'en'))).toBe('Abridged edition, English');
    expect(versionLabel(linked(null))).toBe('Urdu');
  });
});

describe('metaDescription', () => {
  const fallback = 'Atomic Habits by James Clear: Paperback, English, Rs 1,095.';

  it('uses the description, on one line, when it is short', () => {
    expect(metaDescription('Small habits,\n\n big   results.', fallback)).toBe('Small habits, big results.');
  });

  it('falls back to the generated line when the description is missing or blank', () => {
    expect(metaDescription(null, fallback)).toBe(fallback);
    expect(metaDescription('  \n ', fallback)).toBe(fallback);
  });

  it('cuts a long description at a word, with an ellipsis, never inside a character', () => {
    const long = 'word '.repeat(60) + 'end';
    const out = metaDescription(long, fallback);
    expect(out.endsWith('word…')).toBe(true);
    expect(Array.from(out).length).toBeLessThanOrEqual(155);
    const urdu = 'کتاب '.repeat(60);
    expect(metaDescription(urdu, fallback)).toMatch(/^(کتاب )+کتاب…$/u);
  });
});

describe('editions of a book and its translations', () => {
  const urdu = {
    slug: 'atomic-habits-urdu',
    title: 'Atomic Habits (Urdu)',
    titleUr: 'ایٹمی عادتیں',
    originalLanguage: 'en',
    relationType: 'TRANSLATION' as const,
    editions: [
      {
        id: 'u1',
        format: 'PAPERBACK' as const,
        languageCode: 'ur',
        publisher: { slug: 'up', name: 'Urdu Publisher' },
        price: { pricePaisa: 85_000 },
        availability: { state: 'in_stock' as const, canBuy: true },
      },
      {
        id: 'u2',
        format: 'HARDCOVER' as const,
        languageCode: 'ur',
        publisher: null,
        price: { pricePaisa: 145_000 },
        availability: { state: 'out_of_stock' as const, canBuy: false },
      },
    ],
  };
  const w = work({
    editions: [
      edition(),
      edition({
        id: 'e2',
        isDefault: false,
        publisher: { slug: 'b', name: 'Publisher B' },
        price: { pricePaisa: 89_500 },
        contributors: [{ slug: 't', name: 'A Translator', role: 'TRANSLATOR' }],
      }),
      edition({
        id: 'e3',
        isDefault: false,
        format: 'HARDCOVER',
        price: { pricePaisa: 320_000 },
        availability: { state: 'on_order', canBuy: true },
      }),
    ],
    translations: [urdu],
  });

  it('lists the book’s editions, then its translations’ editions, each linking to its own page', () => {
    const rows = editionRows(w, w.editions[1]!);
    expect(rows.map((r) => [r.label, r.href, r.current])).toEqual([
      ['English, paperback', '/books/atomic-habits', false],
      ['English, paperback', '/books/atomic-habits?edition=e2', true],
      ['English, hardcover', '/books/atomic-habits?edition=e3', false],
      ['Urdu translation, paperback', '/books/atomic-habits-urdu', false],
      ['Urdu translation, hardcover', '/books/atomic-habits-urdu?edition=u2', false],
    ]);
    expect(rows[1]).toMatchObject({ publisher: 'Publisher B', translator: 'A Translator', year: '2018' });
    expect(rows[3]).toMatchObject({ titleUr: 'ایٹمی عادتیں', publisher: 'Urdu Publisher' });
  });

  it('offers language, format and publisher, each choice keeping the others where it can', () => {
    const { languages, formats, publishers } = editionChoices(w, w.editions[0]!);
    expect(languages).toEqual([
      { label: 'English', note: 'Original', href: '/books/atomic-habits', current: true },
      { label: 'Urdu', note: 'Translation, from Rs 850', href: '/books/atomic-habits-urdu', current: false },
    ]);
    expect(formats).toEqual([
      { label: 'Paperback', note: 'From Rs 895', href: '/books/atomic-habits', current: true },
      { label: 'Hardcover', note: 'Rs 3,200, on order', href: '/books/atomic-habits?edition=e3', current: false },
    ]);
    expect(publishers).toEqual([
      { label: 'Sample Publisher A', note: 'Rs 1,095, in stock', href: '/books/atomic-habits', current: true },
      { label: 'Publisher B', note: 'Rs 895, in stock', href: '/books/atomic-habits?edition=e2', current: false },
    ]);
  });

  it('on a translation, offers the original language first', () => {
    const t = work({
      slug: 'atomic-habits-urdu',
      original: { slug: 'atomic-habits', title: 'Atomic Habits', titleUr: null, originalLanguage: 'en' },
      editions: [edition({ languageCode: 'ur' })],
    });
    expect(editionChoices(t, t.editions[0]!).languages).toEqual([
      { label: 'English', note: 'Original', href: '/books/atomic-habits', current: false },
      { label: 'Urdu', note: 'Translation', href: '/books/atomic-habits-urdu', current: true },
    ]);
  });
});
