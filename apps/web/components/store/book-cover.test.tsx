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
