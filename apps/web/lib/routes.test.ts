import type { AVAILABILITY_FILTERS, ListSort } from '@rp/shared/catalog';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  requestBookHref,
  authorHref,
  bookHref,
  booksHref,
  categoryHref,
  helpHref,
  printJobHref,
  SALE_HREF,
  searchHref,
  type ListingFilter,
} from './routes';

describe('storefront URLs', () => {
  it('links books, authors and categories by slug or path', () => {
    expect(bookHref('atomic-habits')).toBe('/books/atomic-habits');
    expect(authorHref('james-clear')).toBe('/authors/james-clear');
    expect(categoryHref('fiction/classics')).toBe('/categories/fiction/classics');
  });

  it('builds listing URLs with only the filters that are set, lists comma-separated', () => {
    expect(booksHref()).toBe('/books');
    expect(booksHref({ sort: 'bestselling' })).toBe('/books?sort=bestselling');
    expect(booksHref({ language: ['ur'], availability: ['preorder', 'on_order'] })).toBe(
      '/books?language=ur&availability=preorder%2Con_order',
    );
    expect(booksHref({ language: [] })).toBe('/books');
  });

  it('takes its filter values from the shared catalog types, so they follow the API (checked by tsc)', () => {
    expectTypeOf<NonNullable<ListingFilter['sort']>>().toEqualTypeOf<Exclude<ListSort, 'relevance'>>();
    expectTypeOf<NonNullable<ListingFilter['availability']>[number]>().toEqualTypeOf<
      (typeof AVAILABILITY_FILTERS)[number]
    >();
  });

  it('encodes search terms, including Urdu', () => {
    expect(searchHref('atomic habits')).toBe('/search?q=atomic+habits');
    expect(searchHref('پیر کامل')).toBe('/search?q=' + new URLSearchParams({ q: 'پیر کامل' }).toString().slice(2));
  });
});

describe('store page links', () => {
  it('build help page and sale links', () => {
    expect(helpHref('returns')).toBe('/help/returns');
    expect(SALE_HREF).toBe('/books?sale=true');
  });
});

describe('requestBookHref', () => {
  it('fills in the title when there is one', () => {
    expect(requestBookHref()).toBe('/request-a-book');
    expect(requestBookHref('  raja gidh ')).toBe('/request-a-book?title=raja+gidh');
    expect(requestBookHref('   ')).toBe('/request-a-book');
  });
});

describe('printJobHref', () => {
  it('opens a print job’s own page with its secret', () => {
    expect(printJobHref(2041, 'abc_DEF-123')).toBe('/print/jobs/2041?t=abc_DEF-123');
  });
});
