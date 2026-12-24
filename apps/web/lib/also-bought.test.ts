import type { WorkCard } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { togetherPicks } from './also-bought';

const card = (slug: string, over: Partial<WorkCard['edition']> = {}): WorkCard => ({
  slug,
  title: `Title of ${slug}`,
  titleUr: null,
  authors: [{ slug: 'cal-newport', name: 'Cal Newport' }],
  editionCount: 1,
  rating: null,
  edition: {
    id: `edition-${slug}`,
    format: 'PAPERBACK',
    languageCode: 'en',
    coverPath: `covers/${slug}.webp`,
    price: { pricePaisa: 95_000, wasPaisa: 120_000, percentOff: 20 },
    availability: { state: 'in_stock', canBuy: true },
    ...over,
  },
});

describe('togetherPicks (the Added sheet’s Often bought together)', () => {
  it('gives each book’s edition, cover and the price the shopper pays', () => {
    expect(togetherPicks([card('deep-work')])).toEqual([
      {
        slug: 'deep-work',
        title: 'Title of deep-work',
        titleUr: null,
        author: 'Cal Newport',
        editionId: 'edition-deep-work',
        coverPath: 'covers/deep-work.webp',
        pricePaisa: 95_000,
      },
    ]);
  });

  it('leaves out a book that can’t be ordered now, should one come', () => {
    const gone = card('gone', { availability: { state: 'out_of_stock', canBuy: false } });
    expect(togetherPicks([gone, card('kept')]).map((p) => p.slug)).toEqual(['kept']);
  });
});
