import type { QuoteLine } from '@rp/shared/checkout';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CartLine } from './cart-view';

const line = (over: Partial<QuoteLine>): QuoteLine => ({
  editionId: '00000000-0000-4000-8000-000000000001',
  slug: 'raja-gidh',
  title: 'Raja Gidh',
  titleUr: null,
  authors: ['Bano Qudsia'],
  format: 'PAPERBACK',
  languageCode: 'ur',
  coverPath: null,
  unitPricePaisa: 110_000,
  wasPaisa: null,
  quantity: 1,
  availability: { state: 'in_stock', canBuy: true },
  maxQuantity: 5,
  problem: null,
  problemCode: null,
  ...over,
});
const html = (l: QuoteLine) => renderToStaticMarkup(<CartLine line={l} onQuantity={() => {}} onRemove={() => {}} />);
const text = (markup: string) => markup.replace(/<[^>]+>/g, ' ');

describe('CartLine', () => {
  it('says a sold-out book is out of stock once, on its stock line, marked in red', () => {
    const out = html(
      line({
        availability: { state: 'out_of_stock', canBuy: false },
        maxQuantity: 0,
        problem: 'Out of stock',
        problemCode: 'OUT_OF_STOCK',
      }),
    );
    expect(text(out).match(/Out of stock/g)).toHaveLength(1);
    expect(out).toMatch(/<p class="[^"]*text-bad[^"]*"><span aria-hidden="true"[^>]*><\/span>Out of stock<\/p>/);
  });

  it('still says when more copies are asked for than are left', () => {
    const tooMany = html(line({ quantity: 4, maxQuantity: 2, problem: 'Only 2 left', problemCode: 'TOO_MANY' }));
    expect(text(tooMany)).toContain('In stock');
    expect(text(tooMany)).toContain('Only 2 left');
  });
});

describe('CartLine’s Save for later and Remove', () => {
  it('offers Save for later when it can, and Remove in red, each naming the book for screen readers', () => {
    const markup = renderToStaticMarkup(
      <CartLine line={line({})} onQuantity={() => {}} onRemove={() => {}} onSaveForLater={() => {}} />,
    );
    expect(text(markup)).toContain('Save for later  Raja Gidh');
    expect(markup).toMatch(
      /<button[^>]*class="[^"]*text-bad[^"]*"[^>]*>Remove<span class="sr-only"> Raja Gidh<\/span>/,
    );
    expect(text(html(line({})))).not.toContain('Save for later');
  });
});
