import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReadersAlsoLike } from './readers-also-like';

afterEach(() => vi.unstubAllEnvs());

describe('ReadersAlsoLike', () => {
  it('links to each author’s page by name', () => {
    const html = renderToStaticMarkup(
      <ReadersAlsoLike
        authors={[
          { slug: 'bano-qudsia', name: 'Bano Qudsia', nameUr: null, photoPath: null },
          { slug: 'nimra-ahmed', name: 'Nimra Ahmed', nameUr: null, photoPath: null },
        ]}
      />,
    );
    expect(html).toContain('Readers also like');
    // The initials are hidden from screen readers: each link is named by the author's name alone.
    expect(html).toMatch(
      /<a [^>]*href="\/authors\/bano-qudsia"[^>]*><span aria-hidden="true"[^>]*><span[^>]*>BQ<\/span><\/span>Bano Qudsia<\/a>/,
    );
    expect(html).toMatch(
      /<a [^>]*href="\/authors\/nimra-ahmed"[^>]*><span aria-hidden="true"[^>]*><span[^>]*>NA<\/span><\/span>Nimra Ahmed<\/a>/,
    );
  });

  it('shows an author’s photo when staff uploaded one', () => {
    vi.stubEnv('COVERS_BASE_URL', 'https://example.supabase.co/storage/v1/object/public/covers/');
    const html = renderToStaticMarkup(
      <ReadersAlsoLike
        authors={[{ slug: 'bano-qudsia', name: 'Bano Qudsia', nameUr: null, photoPath: 'contributors/bq/photo.jpg' }]}
      />,
    );
    expect(html).toMatch(/<img[^>]*alt=""/);
    expect(html).toContain('contributors%2Fbq%2Fphoto.jpg');
    expect(html).toMatch(/Bano Qudsia<\/a>/);
  });

  it('shows nothing until readers pair authors', () => {
    expect(renderToStaticMarkup(<ReadersAlsoLike authors={[]} />)).toBe('');
  });
});
