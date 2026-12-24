import { describe, expect, it } from 'vitest';
import { POST_LINK_PROBLEM, socialPostInputSchema, socialPostPatchSchema, socialPostsOrderSchema } from './content';
import { MAX_SOCIAL_POSTS, socialNetwork } from './social';

describe('socialNetwork', () => {
  it('knows the shop’s networks from a post’s link, on any of their subdomains', () => {
    expect(socialNetwork('https://www.instagram.com/p/C1a2b3c4d5/')).toBe('Instagram');
    expect(socialNetwork('https://instagram.com/reel/C1a2b3c4d5')).toBe('Instagram');
    expect(socialNetwork('https://www.tiktok.com/@readersplanet/video/7312345678901234567')).toBe('TikTok');
    expect(socialNetwork('https://vm.tiktok.com/ZSabc123/')).toBe('TikTok');
    expect(socialNetwork('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('YouTube');
    expect(socialNetwork('https://youtu.be/dQw4w9WgXcQ')).toBe('YouTube');
    expect(socialNetwork('https://m.facebook.com/readersplanet/posts/123')).toBe('Facebook');
    expect(socialNetwork('https://fb.watch/abc123/')).toBe('Facebook');
  });

  it('refuses other sites, lookalikes and things that aren’t links', () => {
    for (const link of [
      'https://example.com/post',
      'https://notinstagram.com/p/1',
      'https://instagram.com.evil.example/p/1',
      'https://evil.example/instagram.com/p/1',
      'instagram.com/p/1',
      'not a link',
      '',
    ]) {
      expect(socialNetwork(link), link).toBeNull();
    }
  });
});

describe('social post schemas', () => {
  const post = {
    imagePath: 'social/0123456789abcdef.jpg',
    url: 'https://www.instagram.com/p/C1a2b3c4d5/',
    label: '  New arrivals this week ',
  };

  it('takes a stored picture, the post’s https link on a known network, and a short label', () => {
    expect(socialPostInputSchema.parse(post)).toEqual({ ...post, label: 'New arrivals this week' });
    expect(socialPostPatchSchema.parse({ label: 'December reading list' })).toEqual({ label: 'December reading list' });
  });

  it('says what to paste for a link that isn’t a post on a known network, or isn’t https', () => {
    for (const url of ['https://example.com/p/1', 'http://www.instagram.com/p/C1a2b3c4d5/', 'instagram.com/p/1']) {
      const result = socialPostInputSchema.safeParse({ ...post, url });
      expect(result.success, url).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({ path: ['url'], message: POST_LINK_PROBLEM });
    }
  });

  it('refuses a blank or long label, a picture not stored by the shop, and empty changes', () => {
    expect(socialPostInputSchema.safeParse({ ...post, label: '  ' }).success).toBe(false);
    expect(socialPostInputSchema.safeParse({ ...post, label: 'x'.repeat(81) }).success).toBe(false);
    for (const imagePath of [
      'social/../editions/x.jpg',
      'https://example.com/a.jpg',
      'editions/abc/0123456789abcdef.jpg',
    ]) {
      expect(socialPostInputSchema.safeParse({ ...post, imagePath }).success, imagePath).toBe(false);
    }
    expect(socialPostPatchSchema.safeParse({}).success).toBe(false);
    expect(socialPostPatchSchema.safeParse({ imagePath: post.imagePath }).success).toBe(false);
  });

  it('takes every post once, in the new order', () => {
    const ids = ['0190f0a0-0000-7000-8000-000000000001', '0190f0a0-0000-7000-8000-000000000002'];
    expect(socialPostsOrderSchema.parse({ ids })).toEqual({ ids });
    expect(socialPostsOrderSchema.safeParse({ ids: [ids[0], ids[0]] }).success).toBe(false);
    expect(socialPostsOrderSchema.safeParse({ ids: [] }).success).toBe(false);
    const many = Array.from(
      { length: MAX_SOCIAL_POSTS + 1 },
      (_, i) => `0190f0a0-0000-7000-8000-${String(i).padStart(12, '0')}`,
    );
    expect(socialPostsOrderSchema.safeParse({ ids: many }).success).toBe(false);
  });
});
