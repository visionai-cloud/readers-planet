import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ReadersAlsoLike } from './readers-also-like';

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
      /<a [^>]*href="\/authors\/bano-qudsia"[^>]*><span aria-hidden="true"[^>]*>BQ<\/span>Bano Qudsia<\/a>/,
    );
    expect(html).toMatch(
      /<a [^>]*href="\/authors\/nimra-ahmed"[^>]*><span aria-hidden="true"[^>]*>NA<\/span>Nimra Ahmed<\/a>/,
    );
  });

  it('shows nothing until readers pair authors', () => {
    expect(renderToStaticMarkup(<ReadersAlsoLike authors={[]} />)).toBe('');
  });
});
