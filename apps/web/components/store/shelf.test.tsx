import type { WorkCard } from '@rp/shared/catalog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Shelf } from './shelf';

const book = {
  slug: 'deep-work',
  title: 'Deep Work',
  titleUr: null,
  authors: [{ slug: 'cal-newport', name: 'Cal Newport' }],
  editionCount: 1,
  rating: null,
  edition: {
    id: 'e1',
    format: 'PAPERBACK',
    languageCode: 'en',
    coverPath: null,
    price: { pricePaisa: 95_000 },
    availability: { state: 'in_stock', canBuy: true },
  },
} as WorkCard;

describe('Shelf', () => {
  it('links to its full listing when it has one (Readers also bought has none)', () => {
    expect(
      renderToStaticMarkup(<Shelf id="s" title="New releases" href="/books?sort=newest" books={[book]} />),
    ).toContain('View all');
    const pairings = renderToStaticMarkup(<Shelf id="s" title="Readers also bought" books={[book]} />);
    expect(pairings).toContain('Readers also bought');
    expect(pairings).not.toContain('View all');
  });

  it('shows nothing without books', () => {
    expect(renderToStaticMarkup(<Shelf id="s" title="Readers also bought" books={[]} />)).toBe('');
    // Nor a gap where it would have been.
    expect(renderToStaticMarkup(<Shelf id="s" title="Coming soon" books={[]} belowFold />)).toBe('');
  });
});
