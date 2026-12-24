import { describe, expect, it } from 'vitest';
import { lookInsideLink, lookInsideOf, pageName, samplePagesLabel } from './look-inside';

const BASE = 'https://example.supabase.co/storage/v1/object/public/covers/';
const pages = [
  { id: 'p1', path: 'editions/e1/pages/aaa.jpg', caption: 'Contents' },
  { id: 'p2', path: 'editions/e1/pages/bbb.png', caption: null },
];

describe('lookInsideOf', () => {
  it('gives each page its address in the covers bucket, and the video its privacy-enhanced player', () => {
    expect(lookInsideOf({ samplePages: pages, videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }, BASE)).toEqual(
      {
        pages: [
          { id: 'p1', src: `${BASE}editions/e1/pages/aaa.jpg`, caption: 'Contents' },
          { id: 'p2', src: `${BASE}editions/e1/pages/bbb.png`, caption: null },
        ],
        video: {
          embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1',
          tall: false,
        },
      },
    );
  });

  it('plays a Short upright', () => {
    const look = lookInsideOf({ samplePages: [], videoUrl: 'https://www.youtube.com/shorts/dQw4w9WgXcQ' }, BASE);
    expect(look?.video?.tall).toBe(true);
  });

  it('shows no pages where the covers bucket isn’t set up, and nothing at all with neither pages nor video', () => {
    expect(lookInsideOf({ samplePages: pages, videoUrl: null }, undefined)).toBeNull();
    expect(
      lookInsideOf({ samplePages: pages, videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }, undefined),
    ).toMatchObject({ pages: [], video: { tall: false } });
    expect(lookInsideOf({ samplePages: [], videoUrl: null }, BASE)).toBeNull();
    // A link that isn't a YouTube video (the database refuses one; this is belt and braces): no player.
    expect(lookInsideOf({ samplePages: [], videoUrl: 'https://example.com/v' }, BASE)).toBeNull();
  });
});

describe('labels', () => {
  it('count the pages', () => {
    expect(samplePagesLabel(1)).toBe('1 sample page');
    expect(samplePagesLabel(12)).toBe('12 sample pages');
  });

  it('name a page by its caption and its place', () => {
    expect(pageName({ caption: 'Contents' }, 0, 12)).toBe('Contents, page 1 of 12');
    expect(pageName({ caption: null }, 2, 12)).toBe('Page 3 of 12');
  });

  it('say what the way in opens: the pages, or the video when there are none', () => {
    expect(lookInsideLink({ pages: [{ id: 'p', src: 's', caption: null }], video: null })).toBe('Look inside (1 page)');
    expect(
      lookInsideLink({ pages: pages.map((p) => ({ ...p, src: 's' })), video: { embedUrl: 'e', tall: false } }),
    ).toBe('Look inside (2 pages)');
    expect(lookInsideLink({ pages: [], video: { embedUrl: 'e', tall: false } })).toBe('Watch the flip-through video');
  });
});
