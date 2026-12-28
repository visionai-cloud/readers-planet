import type { WorkCard } from '@rp/shared/catalog';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookCard } from './book-card';

afterEach(() => vi.unstubAllEnvs());

const book = {
  slug: 'atomic-habits',
  title: 'Atomic Habits',
  titleUr: null,
  authors: [{ slug: 'james-clear', name: 'James Clear' }],
  rating: null,
  edition: {
    id: 'e1',
    format: 'PAPERBACK',
    languageCode: 'en',
    coverPath: 'ab/c.jpg',
    price: { pricePaisa: 146_000, wasPaisa: null },
    availability: { state: 'in_stock' },
  },
} as unknown as WorkCard;

describe('BookCard', () => {
  it('loads its cover at once when it is in the first screen of a list (eager), lazily otherwise', () => {
    vi.stubEnv('COVERS_BASE_URL', 'https://example.supabase.co/storage/v1/object/public/covers/');
    expect(renderToStaticMarkup(<BookCard book={book} eager />)).toMatch(/fetchPriority="high"|fetchpriority="high"/);
    expect(renderToStaticMarkup(<BookCard book={book} />)).toMatch(/loading="lazy"/);
  });
});

describe('BookCard actions and rating', () => {
  const html = (b: WorkCard) => renderToStaticMarkup(<BookCard book={b} />);
  const inState = (state: string) => ({ ...book, edition: { ...book.edition, availability: { state } } }) as WorkCard;

  it('offers the action the stock allows', () => {
    expect(html(inState('in_stock'))).toContain('Add to cart');
    expect(html(inState('on_order'))).toContain('Order now');
    expect(html(inState('preorder'))).toContain('Pre-order');
    expect(html(inState('unavailable'))).not.toMatch(/Add to cart|Notify me/);
  });

  it('offers Notify me for a book out of stock: an alert (as on the book page), not a WhatsApp message', () => {
    vi.stubEnv('WHATSAPP_NUMBER', '0300 1234567');
    const out = html(inState('out_of_stock'));
    expect(out).toContain('Notify me');
    expect(out).toContain('when Atomic Habits is back');
    expect(out).not.toContain('wa.me');
    // Waiting to know who is signed in: a guest is then sent to sign in, a customer sets it in one tap.
    expect(out).toMatch(/<button[^>]*disabled/);
  });

  it('shows the Goodreads rating only when staff have entered one', () => {
    expect(html(book)).not.toContain('Rated');
    expect(html(book)).not.toContain('Goodreads');
    const rated = html({ ...book, rating: { rating: 387, count: 48_210 } });
    expect(rated).toContain('Rated 3.87 out of 5 from 48,210 ratings on Goodreads');
  });

  it('says on the card itself that the rating is Goodreads’, so shoppers don’t take it for the shop’s own', () => {
    const rated = html({ ...book, rating: { rating: 387, count: 48_210 } });
    // What sighted shoppers see: the card without its screen-reader-only text.
    const seen = rated.replace(/<span class="sr-only">[^<]*<\/span>/g, '');
    expect(seen).toContain('3.87 on Goodreads');
    // One star and the exact average: a row of five, the count and "on Goodreads" don't fit a phone's card. A row
    // filled to 3 for 3.87 also looked like a poor score.
    expect(seen).not.toContain('★★');
    expect(seen).not.toContain('48,210');
  });
});
