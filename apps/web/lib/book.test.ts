import type { WorkDetail } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { bookJsonLd, credits, editionDetails, pickEdition } from './book';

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
});
