import { describe, expect, it } from 'vitest';
import {
  filterCount,
  formHref,
  listingHref,
  listingMetadata,
  listingParams,
  listingQuery,
  pageHref,
  pageItems,
  pagesFrom,
  priceBands,
  quickFilters,
  readListing,
  withoutFilters,
  withoutValue,
  shownSoFar,
} from './listing';

describe('readListing', () => {
  it('reads filters from comma lists and repeated keys, removing duplicates', () => {
    expect(
      readListing({
        sort: 'price_asc',
        language: ['en,ur', 'en'],
        format: 'PAPERBACK',
        availability: 'in_stock,preorder',
        publisher: 'sample-publisher-a',
        authors: 'james-clear,umera-ahmed',
        page: '3',
      }),
    ).toEqual({
      sort: 'price_asc',
      language: ['en', 'ur'],
      format: ['PAPERBACK'],
      availability: ['in_stock', 'preorder'],
      publisher: ['sample-publisher-a'],
      authors: ['james-clear', 'umera-ahmed'],
      page: 3,
    });
  });

  it('drops values the API would reject, so an old or edited link still shows the books', () => {
    expect(
      readListing({
        sort: 'relevance',
        language: 'english,ur',
        format: 'SCROLL',
        availability: 'unavailable',
        publisher: 'Not A Slug',
        authors: 'James Clear',
        page: '0',
      }),
    ).toEqual({ language: ['ur'], format: [], availability: [], publisher: [], authors: [], page: 1 });
    expect(readListing({ page: '501' }).page).toBe(1);
    expect(readListing({ page: '2.5' }).page).toBe(1);
  });

  it('treats the default sort (newest) as no sort, so /books?sort=newest is the same page as /books', () => {
    expect(readListing({ sort: 'newest' })).not.toHaveProperty('sort');
  });

  it('reads prices in rupees from the URL and keeps them in paisa', () => {
    expect(readListing({ priceMin: '500', priceMax: '1,500' })).toMatchObject({ priceMin: 50_000, priceMax: 150_000 });
    expect(readListing({ priceMin: 'cheap', priceMax: '' })).not.toHaveProperty('priceMin');
  });

  it('swaps a minimum price above the maximum instead of failing', () => {
    expect(readListing({ priceMin: '2000', priceMax: '500' })).toMatchObject({ priceMin: 50_000, priceMax: 200_000 });
  });

  it('keeps at most 20 values per filter, as the API allows', () => {
    const many = Array.from({ length: 30 }, (_, i) => `p-${i}`).join(',');
    expect(readListing({ publisher: many }).publisher).toHaveLength(20);
  });
});

describe('listingQuery', () => {
  it('asks the API for one page with filter counts, prices in paisa', () => {
    const l = readListing({ language: 'ur', priceMax: '1000', page: '2' });
    expect(listingQuery(l, 'fiction/classics')).toEqual({
      category: 'fiction/classics',
      language: ['ur'],
      format: [],
      availability: [],
      publisher: [],
      authors: [],
      priceMax: 100_000,
      page: 2,
      pageSize: 24,
      facets: true,
    });
  });
});

describe('listingHref', () => {
  it('writes only what is set, prices in rupees, page 1 left out', () => {
    expect(listingHref('/books', readListing({}))).toBe('/books');
    expect(listingHref('/books', readListing({ sort: 'title', language: 'en,ur', priceMin: '500', page: '1' }))).toBe(
      '/books?sort=title&language=en%2Cur&priceMin=500',
    );
    expect(listingHref('/categories/fiction', { ...readListing({}), page: 4 })).toBe('/categories/fiction?page=4');
  });
});

describe('withoutValue', () => {
  it('removes one filter value and goes back to page 1', () => {
    const l = readListing({ language: 'en,ur', priceMin: '500', page: '3' });
    expect(withoutValue(l, 'language', 'en')).toEqual({ ...l, language: ['ur'], page: 1 });
    expect(withoutValue(l, 'priceMin')).toEqual({ ...l, priceMin: undefined, page: 1 });
  });
});

describe('sale listings', () => {
  it('read ?sale=true as a filter that travels in links and forms and can be removed', () => {
    const l = readListing({ sale: 'true', language: 'ur' });
    expect(l.sale).toBe(true);
    expect(readListing({ sale: 'yes' }).sale).toBeUndefined();
    expect(listingHref('/books', l)).toBe('/books?language=ur&sale=true');
    expect(listingQuery(l)).toMatchObject({ sale: true });
    expect(filterCount(l)).toBe(2);
    expect(formHref('/books', [['sale', 'true']])).toBe('/books?sale=true');
    expect(listingHref('/books', withoutValue(l, 'sale'))).toBe('/books?language=ur');
  });
});

describe('pageItems', () => {
  it('lists every page when there are few', () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('shows the first, last and neighbouring pages, with gaps for the rest', () => {
    expect(pageItems(1, 20)).toEqual([1, 2, 'gap', 20]);
    expect(pageItems(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
    expect(pageItems(20, 20)).toEqual([1, 'gap', 19, 20]);
  });

  it('shows a page instead of a gap that would hide only that one page', () => {
    expect(pageItems(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
    expect(pageItems(17, 20)).toEqual([1, 'gap', 16, 17, 18, 19, 20]);
  });
});

describe('listingMetadata', () => {
  const origin = 'https://readersplanet.pk';
  const meta = (sp: Record<string, string>) =>
    listingMetadata(origin, {
      title: 'Fiction',
      description: 'Fiction books.',
      path: '/categories/fiction',
      listing: readListing(sp),
      allowIndexing: true,
    });

  it('points the canonical link at the page itself, keeping the page number', () => {
    expect(meta({})).toEqual({
      title: 'Fiction',
      description: 'Fiction books.',
      alternates: { canonical: 'https://readersplanet.pk/categories/fiction' },
    });
    expect(meta({ page: '2' }).alternates).toEqual({ canonical: 'https://readersplanet.pk/categories/fiction?page=2' });
  });

  it('keeps filtered and re-sorted copies of a listing out of search results, pointing at the plain listing', () => {
    const variants: Record<string, string>[] = [
      { language: 'ur' },
      { sort: 'price_asc' },
      { priceMax: '1000', page: '2' },
    ];
    for (const sp of variants) {
      expect(meta(sp)).toMatchObject({
        alternates: { canonical: 'https://readersplanet.pk/categories/fiction' },
        robots: { index: false, follow: true },
      });
    }
  });
});

describe('listingParams', () => {
  it('writes the filters as URL values, prices in rupees without floats', () => {
    expect(listingParams(readListing({ language: 'en,ur', priceMin: '1095.50', sort: 'title', page: '2' }))).toEqual({
      sort: 'title',
      language: 'en,ur',
      format: '',
      availability: '',
      publisher: '',
      authors: '',
      priceMin: '1095.50',
      priceMax: undefined,
      sale: undefined,
      rating: undefined,
    });
  });
});

describe('filterCount', () => {
  it('counts each filter value and price bound (the Filter button badge)', () => {
    expect(filterCount(readListing({}))).toBe(0);
    expect(filterCount(readListing({ language: 'en,ur', format: 'PAPERBACK', priceMax: '500' }))).toBe(4);
  });
});

describe('formHref', () => {
  it('gives a submitted form the same URL as a link to that listing: normal order, no default sort, no page', () => {
    const fields: [string, string][] = [
      ['availability', 'in_stock'],
      ['language', 'ur'],
      ['language', 'en'],
      ['sort', 'newest'],
      ['priceMax', '1,500'],
      ['priceMin', ''],
    ];
    expect(formHref('/books', fields)).toBe('/books?language=ur%2Cen&availability=in_stock&priceMax=1500');
  });
});

describe('listingMetadata before launch', () => {
  it('keeps nofollow on filtered copies while the site is not indexed, rather than inviting crawlers in', () => {
    const meta = listingMetadata('http://localhost:3000', {
      title: 'All books',
      description: 'All books.',
      path: '/books',
      listing: readListing({ language: 'ur' }),
      allowIndexing: false,
    });
    expect(meta.robots).toEqual({ index: false, follow: false });
  });
});

describe('search listings', () => {
  it('reads the search text: trimmed, 2 to 100 characters, at least 2 left once Urdu marks are folded', () => {
    expect(readListing({ q: '  atomic habits ' }, { search: true }).q).toBe('atomic habits');
    expect(readListing({ q: 'پیر کامل' }, { search: true }).q).toBe('پیر کامل');
    for (const q of ['a', ' ', 'x'.repeat(101), 'ًٌ'])
      expect(readListing({ q }, { search: true })).not.toHaveProperty('q');
  });

  it('defaults to relevance when searching, so only a different sort is kept', () => {
    expect(readListing({ q: 'atomic', sort: 'relevance' }, { search: true })).not.toHaveProperty('sort');
    expect(readListing({ q: 'atomic', sort: 'newest' }, { search: true }).sort).toBe('newest');
    expect(readListing({ sort: 'relevance' }, { search: true })).not.toHaveProperty('sort');
  });

  it('keeps the search in every link, through filters and Clear all', () => {
    const l = readListing({ q: 'atomic', language: 'ur', page: '2' }, { search: true });
    expect(listingHref('/search', l)).toBe('/search?q=atomic&language=ur&page=2');
    expect(listingHref('/search', withoutValue(l, 'language', 'ur'))).toBe('/search?q=atomic');
    expect(listingQuery(l)).toMatchObject({ q: 'atomic', language: ['ur'] });
    expect(
      formHref('/search', [
        ['q', 'atomic'],
        ['sort', 'relevance'],
        ['format', 'PAPERBACK'],
      ]),
    ).toBe('/search?q=atomic&format=PAPERBACK');
  });
});

describe('search text outside the search page', () => {
  it('is ignored on category, all-books and author pages, so ?q= cannot make extra copies of them', () => {
    expect(readListing({ q: 'atomic', language: 'ur' })).not.toHaveProperty('q');
  });

  it('keeps any listing with a search out of the index, should one slip through', () => {
    const meta = listingMetadata('https://readersplanet.pk', {
      title: 'All books',
      description: 'All books.',
      path: '/books',
      listing: readListing({ q: 'atomic' }, { search: true }),
      allowIndexing: true,
    });
    expect(meta).toMatchObject({
      alternates: { canonical: 'https://readersplanet.pk/books' },
      robots: { index: false },
    });
  });
});

describe('Show more books (upto)', () => {
  it('reads pages 1 to N together, from 2 to 5, and starts from page 1', () => {
    expect(readListing({ upto: '3' }).upto).toBe(3);
    expect(readListing({ upto: '3', page: '5' })).toMatchObject({ upto: 3, page: 1 });
    for (const bad of ['1', '6', 'x', '-2']) expect(readListing({ upto: bad }).upto, bad).toBeUndefined();
  });

  it('keeps it in its own links, after the filters', () => {
    expect(listingHref('/books', readListing({ upto: '2', language: 'ur' }))).toBe('/books?language=ur&upto=2');
  });

  it('drops it when a filter chip or Clear filters changes the list, which starts again from page 1', () => {
    const l = readListing({ upto: '4', language: 'ur,en', sale: 'true' });
    expect(withoutValue(l, 'language', 'ur').upto).toBeUndefined();
    expect(withoutValue(l, 'sale').upto).toBeUndefined();
    expect(withoutFilters(l).upto).toBeUndefined();
  });

  it('counts as being on page N for page links, which leave it out (they show one page each)', () => {
    const l = readListing({ upto: '3', language: 'ur' });
    expect(pagesFrom(l)).toBe(3);
    expect(pagesFrom(readListing({ page: '7' }))).toBe(7);
    expect(pageHref('/books', l, 4)).toBe('/books?language=ur&page=4');
    expect(pageHref('/books', l, 1)).toBe('/books?language=ur');
  });

  it('is a variant for search engines: the plain listing is canonical, and it stays out of results', () => {
    const meta = listingMetadata('https://rp.pk', {
      title: 'Fiction',
      description: '',
      path: '/categories/fiction',
      listing: readListing({ upto: '3' }),
      allowIndexing: true,
    });
    expect(meta.alternates?.canonical).toBe('https://rp.pk/categories/fiction');
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it('says how far through the list a phone has got', () => {
    expect(shownSoFar(readListing({ upto: '2' }), 24 * 2, 100)).toEqual({ shown: 48, next: 3, more: true });
    expect(shownSoFar(readListing({}), 24, 30)).toEqual({ shown: 24, next: 2, more: true });
    expect(shownSoFar(readListing({ upto: '2' }), 30, 30)).toEqual({ shown: 30, next: 3, more: false });
    // Past five pages, phones go on with numbered pages.
    expect(shownSoFar(readListing({ upto: '5' }), 120, 500).more).toBe(false);
  });
});

describe('quickFilters (an author’s All books chips)', () => {
  const facets = {
    language: [
      { value: 'ur', count: 10 },
      { value: 'en', count: 2 },
    ],
    format: [],
    availability: [
      { value: 'in_stock', count: 7 },
      { value: 'out_of_stock', count: 5 },
    ],
    publisher: [],
    author: [],
    onSale: 0,
    rating: [],
  };

  it('offers all, each language, and in stock, each with its count, keeping the sort', () => {
    const l = readListing({ sort: 'price_asc' });
    expect(quickFilters('/authors/umera-ahmed', l, facets, 12)).toEqual([
      { label: 'All', count: 12, href: '/authors/umera-ahmed?sort=price_asc', current: true },
      { label: 'Urdu', count: 10, href: '/authors/umera-ahmed?sort=price_asc&language=ur', current: false },
      { label: 'English', count: 2, href: '/authors/umera-ahmed?sort=price_asc&language=en', current: false },
      {
        label: 'In stock',
        count: 7,
        href: '/authors/umera-ahmed?sort=price_asc&availability=in_stock',
        current: false,
      },
    ]);
  });

  it('marks the chip that is the whole filter, and none when other filters are set too', () => {
    const ur = quickFilters('/a', readListing({ language: 'ur' }), facets, 12);
    expect(ur.filter((c) => c.current).map((c) => c.label)).toEqual(['Urdu']);
    const more = quickFilters('/a', readListing({ language: 'ur', availability: 'on_order' }), facets, 12);
    expect(more.some((c) => c.current)).toBe(false);
    // Show more books starts again with a chip.
    expect(quickFilters('/a', readListing({ upto: '3' }), facets, 12)[1]!.href).toBe('/a?language=ur');
  });

  it('leaves out chips that wouldn’t narrow the list, and the row when none would', () => {
    const one = { ...facets, language: [{ value: 'ur', count: 12 }], availability: [{ value: 'in_stock', count: 12 }] };
    expect(quickFilters('/a', readListing({}), one, 12)).toEqual([]);
    expect(quickFilters('/a', readListing({}), null, 12)).toEqual([]);
    const noneInStock = { ...facets, availability: [{ value: 'out_of_stock', count: 12 }] };
    expect(quickFilters('/a', readListing({}), noneInStock, 12).map((c) => c.label)).toEqual([
      'All',
      'Urdu',
      'English',
    ]);
  });
});

describe('priceBands (the price filter’s shortcuts)', () => {
  it('sets both bounds at once, keeps the other filters and sort, and starts from page 1', () => {
    const l = readListing({ language: 'ur', sort: 'price_asc', page: '3' });
    expect(priceBands('/books', l)).toEqual([
      { label: 'Under Rs 1,000', href: '/books?sort=price_asc&language=ur&priceMax=999.99', current: false },
      {
        label: 'Rs 1,000–2,000',
        href: '/books?sort=price_asc&language=ur&priceMin=1000&priceMax=2000',
        current: false,
      },
      { label: 'Over Rs 2,000', href: '/books?sort=price_asc&language=ur&priceMin=2000.01', current: false },
    ]);
  });

  it('marks the band the listing is set to', () => {
    const current = priceBands('/books', readListing({ priceMin: '1000', priceMax: '2000' })).filter((b) => b.current);
    expect(current.map((b) => b.label)).toEqual(['Rs 1,000–2,000']);
  });
});

describe('the Author filter', () => {
  it('travels in links, counts as a filter, and its chip or Clear filters removes it', () => {
    const l = readListing({ authors: 'james-clear,umera-ahmed', language: 'en' });
    expect(listingHref('/books', l)).toBe('/books?language=en&authors=james-clear%2Cumera-ahmed');
    expect(filterCount(l)).toBe(3);
    expect(withoutValue(l, 'authors', 'james-clear').authors).toEqual(['umera-ahmed']);
    expect(withoutFilters(l).authors).toEqual([]);
  });
});

describe('the Goodreads rating filter', () => {
  it('reads N stars and up, travels in links and forms, counts as a filter and can be removed', () => {
    const l = readListing({ rating: '4', language: 'ur' });
    expect(l.rating).toBe(4);
    expect(listingHref('/books', l)).toBe('/books?language=ur&rating=4');
    expect(listingQuery(l)).toMatchObject({ rating: 4 });
    expect(filterCount(l)).toBe(2);
    expect(listingHref('/books', withoutValue(l, 'rating'))).toBe('/books?language=ur');
    expect(withoutFilters(l).rating).toBeUndefined();
  });

  it('takes the lower step when both are ticked (3 stars and up takes in 4), and only the steps offered', () => {
    expect(
      formHref('/books', [
        ['rating', '4'],
        ['rating', '3'],
      ]),
    ).toBe('/books?rating=3');
    for (const rating of ['5', '2', '3.5', 'x']) expect(readListing({ rating }).rating, rating).toBeUndefined();
  });
});
