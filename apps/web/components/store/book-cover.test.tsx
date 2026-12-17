import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookCover } from './book-cover';

afterEach(() => vi.unstubAllEnvs());

const cover = (eager: boolean) =>
  renderToStaticMarkup(
    <BookCover
      slug="atomic-habits"
      title="Atomic Habits"
      titleUr={null}
      coverPath="ab/c.jpg"
      sizes="360px"
      eager={eager}
    />,
  );

describe('BookCover', () => {
  it("loads a page's main cover at once, with high priority, and other covers lazily", () => {
    vi.stubEnv('COVERS_BASE_URL', 'https://example.supabase.co/storage/v1/object/public/covers/');
    expect(cover(true)).toMatch(/loading="eager"/);
    expect(cover(true)).toMatch(/fetchPriority="high"|fetchpriority="high"/);
    expect(cover(false)).toMatch(/loading="lazy"/);
  });
});

describe('BookCover without an image', () => {
  it('keeps card-size title text, and shrinks it only on covers under 100 px wide (cart thumbnails)', () => {
    const html = renderToStaticMarkup(
      <BookCover
        slug="home-fire"
        title="The Reluctant Fundamentalist"
        titleUr={null}
        author="Mohsin Hamid"
        coverPath={null}
        sizes="64px"
      />,
    );
    const title = /<span class="([^"]*font-serif[^"]*)">The Reluctant Fundamentalist<\/span>/.exec(html)?.[1] ?? '';
    expect(title).toContain('text-[15px]');
    expect(title).toMatch(/@max-\[100px\]:text-\[clamp\(/);
    // Whole words: a word only breaks when it can't fit a line at all.
    expect(title).toContain('break-words');
    expect(title).not.toContain('overflow-wrap:anywhere');
  });
});
