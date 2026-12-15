import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { COVER_PALETTE, coverUrl, fallbackCover } from './covers';

describe('fallbackCover', () => {
  it.each(COVER_PALETTE.map((p) => [p.bg, p.fg]))('text %s / %s meets 4.5:1', (bg, fg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('gives a book the same colours on every page', () => {
    expect(fallbackCover('atomic-habits')).toEqual(fallbackCover('atomic-habits'));
  });

  it('spreads books across the palette', () => {
    const slugs = ['atomic-habits', 'peer-e-kamil', 'raja-gidh', 'home-fire', 'the-psychology-of-money', 'sapiens'];
    expect(new Set(slugs.map((s) => fallbackCover(s).bg)).size).toBeGreaterThanOrEqual(3);
  });
});

describe('coverUrl', () => {
  const base = 'https://example.supabase.co/storage/v1/object/public/covers/';

  it('joins the public bucket URL and the stored path, encoding each segment', () => {
    expect(coverUrl('ab/atomic habits.jpg', base)).toBe(
      'https://example.supabase.co/storage/v1/object/public/covers/ab/atomic%20habits.jpg',
    );
    expect(coverUrl('/ab/c.webp', base.slice(0, -1))).toBe(base + 'ab/c.webp');
  });

  it('is null without a stored cover or a configured bucket', () => {
    expect(coverUrl(null, base)).toBeNull();
    expect(coverUrl('ab/c.jpg', undefined)).toBeNull();
    expect(coverUrl('ab/c.jpg', '')).toBeNull();
  });
});
