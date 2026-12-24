import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TogetherPick } from '@/lib/also-bought';
import { TogetherPicks } from './together-picks';

const pick = (slug: string, pricePaisa: number): TogetherPick => ({
  slug,
  title: slug === 'deep-work' ? 'Deep Work' : 'Ikigai',
  titleUr: null,
  author: 'Cal Newport',
  editionId: `edition-${slug}`,
  coverPath: null,
  pricePaisa,
});
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('TogetherPicks (the Added sheet’s Often bought together)', () => {
  it('offers each book for the price the shopper pays, named for screen readers', () => {
    const html = renderToStaticMarkup(
      <TogetherPicks picks={[pick('deep-work', 95_000), pick('ikigai', 72_500)]} onAdded={() => {}} />,
    );
    expect(text(html)).toContain('Often bought together');
    expect(text(html)).toContain('+ Rs 950 : add Deep Work to your cart');
    expect(text(html)).toContain('+ Rs 725 : add Ikigai to your cart');
  });

  it('shows nothing when no books were paired', () => {
    expect(renderToStaticMarkup(<TogetherPicks picks={[]} onAdded={() => {}} />)).toBe('');
  });
});
