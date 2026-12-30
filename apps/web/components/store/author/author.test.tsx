import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthorPrint } from './author-photo';
import { AuthorJacket } from './jacket';
import { LetterShelf } from './letter-shelf';

afterEach(() => vi.unstubAllEnvs());

const jacket = (over: Partial<Parameters<typeof AuthorJacket>[0]> = {}) =>
  renderToStaticMarkup(
    <AuthorJacket name="Bano Qudsia" nameUr={null} photoPath={null} line="Novelist · 14 books" bio={null} {...over}>
      <button type="button">Follow</button>
    </AuthorJacket>,
  );

describe('AuthorJacket (the top of an author’s page)', () => {
  it('has their photo, loaded at once, and "About the author" in the paragraphs staff wrote', () => {
    vi.stubEnv('COVERS_BASE_URL', 'https://example.supabase.co/storage/v1/object/public/covers/');
    const html = jacket({
      photoPath: 'contributors/bq/photo.jpg',
      nameUr: 'بانو قدسیہ',
      bio: 'Born in 1928.\n\nWrote.',
    });
    expect(html).toContain('contributors%2Fbq%2Fphoto.jpg');
    expect(html).toMatch(/<img[^>]*fetchPriority="high"/i);
    expect(html).toMatch(/<h2 id="about-author">About the author<\/h2>/);
    expect(html).toMatch(/<p[^>]*>Born in 1928\.<\/p><p[^>]*>Wrote\.<\/p>/);
    expect(html).toMatch(/<p lang="ur" dir="rtl"[^>]*>بانو قدسیہ<\/p>/);
  });

  it('shows initials and no empty "About the author" until staff add them', () => {
    const html = jacket();
    expect(html).not.toContain('<img');
    expect(html).toContain('>BQ<');
    expect(html).not.toContain('About the author');
    expect(html).toContain('Follow');
  });

  it('says the name once: the photo and the spine are hidden from screen readers', () => {
    const html = jacket();
    expect(html.match(/<h1>Bano Qudsia<\/h1>/g)).toHaveLength(1);
    expect(html).toMatch(/<div aria-hidden="true"[^>]*><span translate="no">Bano Qudsia<\/span>/);
    expect(renderToStaticMarkup(<AuthorPrint name="Bano Qudsia" photoPath={null} sizes="1px" />)).toMatch(
      /^<span aria-hidden="true"/,
    );
  });
});

describe('LetterShelf (Authors A–Z)', () => {
  it('links each letter to its place, and names the volume of names that start otherwise', () => {
    const html = renderToStaticMarkup(
      <LetterShelf
        letters={[
          { letter: 'A', anchor: 'letter-A' },
          { letter: '#', anchor: 'letter-other' },
        ]}
      />,
    );
    expect(html).toContain('<nav aria-label="Jump to letter">');
    expect(html).toMatch(/<a href="#letter-A">.*?<span>A<\/span>/);
    expect(html).toMatch(/<a href="#letter-other">.*?<span aria-hidden="true">#<\/span><span class="sr-only">Other/);
  });
});
