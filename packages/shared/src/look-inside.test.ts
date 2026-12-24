import { describe, expect, it } from 'vitest';
import { editionVideoSchema, samplePagePatchSchema, samplePagesOrderSchema } from './catalog-admin';
import { MAX_SAMPLE_PAGES, VIDEO_LINK_PROBLEM, videoEmbedUrl, videoLink, youtubeVideo } from './look-inside';

const ID = 'dQw4w9WgXcQ';

describe('youtubeVideo', () => {
  it('reads the video from the links YouTube gives out', () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s`,
      `https://m.youtube.com/watch?feature=share&v=${ID}`,
      `http://www.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?si=AbCdEf123`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}?rel=0`,
      `https://www.youtube.com/live/${ID}`,
      `  https://www.youtube.com/watch?v=${ID}  `,
    ]) {
      expect(youtubeVideo(link), link).toEqual({ id: ID, tall: false });
    }
  });

  it('knows a Short is upright', () => {
    expect(youtubeVideo(`https://www.youtube.com/shorts/${ID}`)).toEqual({ id: ID, tall: true });
    expect(youtubeVideo(`https://youtube.com/shorts/${ID}?feature=share`)).toEqual({ id: ID, tall: true });
  });

  it('refuses anything that isn’t a YouTube video', () => {
    for (const link of [
      '',
      'not a link',
      ID,
      `youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/watch?v=${ID.slice(0, 10)}`,
      `https://www.youtube.com/watch?v=${ID}x`,
      `https://www.youtube.com/watch?list=PL123`,
      `https://www.youtube.com/@readersplanet`,
      `https://www.youtube.com/channel/UC123`,
      `https://youtube.com.evil.example/watch?v=${ID}`,
      `https://evil.example/youtu.be/${ID}`,
      `https://notyoutube.com/watch?v=${ID}`,
      `javascript:alert(1)//https://youtu.be/${ID}`,
      `ftp://youtu.be/${ID}`,
      `https://vimeo.com/123456789`,
      `https://www.instagram.com/reel/${ID}/`,
    ]) {
      expect(youtubeVideo(link), link).toBeNull();
    }
  });
});

describe('videoLink and videoEmbedUrl', () => {
  it('stores one link for a video, whichever form was pasted', () => {
    expect(videoLink({ id: ID, tall: false })).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(videoLink({ id: ID, tall: true })).toBe(`https://www.youtube.com/shorts/${ID}`);
    // Read back, it is the same video.
    expect(youtubeVideo(videoLink({ id: ID, tall: true }))).toEqual({ id: ID, tall: true });
  });

  it('plays from YouTube’s privacy-enhanced address, started by the tap that loads it', () => {
    expect(videoEmbedUrl({ id: ID, tall: false })).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&playsinline=1`,
    );
  });
});

describe('editionVideoSchema', () => {
  it('keeps the link in one form, or takes the video off', () => {
    expect(editionVideoSchema.parse({ videoUrl: `https://youtu.be/${ID}?si=x` })).toEqual({
      videoUrl: `https://www.youtube.com/watch?v=${ID}`,
    });
    expect(editionVideoSchema.parse({ videoUrl: `https://youtube.com/shorts/${ID}` })).toEqual({
      videoUrl: `https://www.youtube.com/shorts/${ID}`,
    });
    expect(editionVideoSchema.parse({ videoUrl: null })).toEqual({ videoUrl: null });
    expect(editionVideoSchema.parse({ videoUrl: '   ' })).toEqual({ videoUrl: null });
  });

  it('says what to paste when it isn’t a YouTube video', () => {
    const result = editionVideoSchema.safeParse({ videoUrl: 'https://vimeo.com/1' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(VIDEO_LINK_PROBLEM);
    expect(editionVideoSchema.safeParse({ videoUrl: `https://youtu.be/${ID}`, extra: 1 }).success).toBe(false);
    expect(editionVideoSchema.safeParse({}).success).toBe(false);
  });
});

describe('sample page schemas', () => {
  it('takes a short caption, or none', () => {
    expect(samplePagePatchSchema.parse({ caption: '  Chapter 1, p. 13 ' })).toEqual({ caption: 'Chapter 1, p. 13' });
    expect(samplePagePatchSchema.parse({ caption: '' })).toEqual({ caption: null });
    expect(samplePagePatchSchema.parse({ caption: null })).toEqual({ caption: null });
    expect(samplePagePatchSchema.safeParse({ caption: 'x'.repeat(61) }).success).toBe(false);
  });

  it('takes every page once, in the new order', () => {
    const ids = ['0190f0a0-0000-7000-8000-000000000001', '0190f0a0-0000-7000-8000-000000000002'];
    expect(samplePagesOrderSchema.parse({ ids })).toEqual({ ids });
    expect(samplePagesOrderSchema.safeParse({ ids: [ids[0], ids[0]] }).success).toBe(false);
    expect(samplePagesOrderSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(samplePagesOrderSchema.safeParse({ ids: ['not-an-id'] }).success).toBe(false);
    const many = Array.from(
      { length: MAX_SAMPLE_PAGES + 1 },
      (_, i) => `0190f0a0-0000-7000-8000-${String(i).padStart(12, '0')}`,
    );
    expect(samplePagesOrderSchema.safeParse({ ids: many }).success).toBe(false);
  });
});
