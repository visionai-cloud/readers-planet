import type { StoreSettings } from '@rp/shared/content';
import type { SocialPost } from '@rp/shared/social';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SocialFeed } from './social-feed';

afterEach(() => vi.unstubAllEnvs());

const settings = {
  instagram: 'https://www.instagram.com/readersplanet',
  tiktok: 'https://www.tiktok.com/@readersplanet',
  youtube: null,
  facebook: null,
} as unknown as StoreSettings;
const post = (n: number, url = 'https://www.instagram.com/p/C1a2b3c4d5/'): SocialPost => ({
  id: `p${n}`,
  imagePath: `social/${String(n).padStart(16, '0')}.jpg`,
  url,
  label: `Post ${n}`,
});

describe('SocialFeed', () => {
  it('shows each post as its picture, opening the post, with the shop’s pages beside the heading', () => {
    vi.stubEnv('COVERS_BASE_URL', 'https://example.supabase.co/storage/v1/object/public/covers/');
    const html = renderToStaticMarkup(
      <SocialFeed posts={[post(1), post(2, 'https://www.tiktok.com/@readersplanet/video/1')]} settings={settings} />,
    );
    expect(html).toContain('From our shelves to your feed');
    expect(html).toContain('Our latest posts on Instagram and TikTok');
    expect(html).toContain('href="https://www.instagram.com/p/C1a2b3c4d5/"');
    expect(html).toContain('Post 1');
    expect(html).toMatch(/Post 2.*, on TikTok/);
    // The pictures come from the store's own bucket (resized by Next), never from the networks.
    expect(html).toContain('social%2F0000000000000001.jpg');
    expect(html).not.toMatch(/src="https:\/\/(www\.)?(instagram|tiktok)/);
    // Every link to a network opens it apart, and says so.
    expect(html.match(/target="_blank" rel="noopener noreferrer"/g)).toHaveLength(4);
    expect(html).toContain('href="https://www.instagram.com/readersplanet"');
    expect(html).not.toContain('YouTube');
  });

  it('shows nothing without posts, or where the pictures can’t be shown (no covers bucket)', () => {
    vi.stubEnv('COVERS_BASE_URL', 'https://example.supabase.co/storage/v1/object/public/covers/');
    expect(renderToStaticMarkup(<SocialFeed posts={[]} settings={settings} />)).toBe('');
    vi.stubEnv('COVERS_BASE_URL', '');
    expect(renderToStaticMarkup(<SocialFeed posts={[post(1)]} settings={settings} />)).toBe('');
  });
});
