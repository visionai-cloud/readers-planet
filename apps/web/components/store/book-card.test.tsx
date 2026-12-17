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
  edition: {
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
