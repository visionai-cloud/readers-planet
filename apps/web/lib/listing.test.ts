import { describe, expect, it } from 'vitest';
import { listingHref, listingMetadata, listingQuery, pageItems, readListing, withoutValue } from './listing';

describe('readListing', () => {
  it('reads filters from comma lists and repeated keys, removing duplicates', () => {
    expect(
      readListing({
        sort: 'price_asc',
        language: ['en,ur', 'en'],
        format: 'PAPERBACK',
        availability: 'in_stock,preorder',
        publisher: 'sample-publisher-a',
        page: '3',
      }),
    ).toEqual({
      sort: 'price_asc',
      language: ['en', 'ur'],
      format: ['PAPERBACK'],
      availability: ['in_stock', 'preorder'],
      publisher: ['sample-publisher-a'],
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
        page: '0',
      }),
    ).toEqual({ language: ['ur'], format: [], availability: [], publisher: [], page: 1 });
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
