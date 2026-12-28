import type { WorkList } from '@rp/shared/catalog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readListing } from '@/lib/listing';
import { FilterFields } from './filter-fields';

const facets: NonNullable<WorkList['facets']> = {
  language: [],
  format: [],
  availability: [],
  publisher: [],
  author: [],
  onSale: 0,
  rating: [
    { value: '4', count: 1 },
    { value: '3', count: 2 },
  ],
};
const ratingInputs = (rating?: string) => {
  const html = renderToStaticMarkup(
    <FilterFields basePath="/books" listing={readListing(rating ? { rating } : {})} facets={facets} idPrefix="t" />,
  );
  return [...html.matchAll(/<input[^>]*name="rating"[^>]*>/g)].map((m) => m[0]);
};

describe('FilterFields: the Goodreads rating', () => {
  it('is one choice (picking 4 stars and up replaces 3 and up), with Any rating to take it off', () => {
    const inputs = ratingInputs();
    expect(inputs).toHaveLength(3);
    for (const input of inputs) expect(input).toContain('type="radio"');
    expect(inputs.map((i) => i.match(/value="([^"]*)"/)?.[1])).toEqual(['', '4', '3']);
    // Nothing picked: Any rating.
    expect(inputs[0]).toContain('checked');
  });

  it('keeps its steps in order, the one picked ticked', () => {
    const inputs = ratingInputs('3');
    expect(inputs.map((i) => i.match(/value="([^"]*)"/)?.[1])).toEqual(['', '4', '3']);
    expect(inputs.map((i) => i.includes('checked'))).toEqual([false, false, true]);
  });
});
