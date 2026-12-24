// Look inside: an edition's sample pages (images in the public covers bucket) and its flip-through video on YouTube.
// No zod here: the storefront imports this file. The request schemas are in catalog-admin.ts.

/** The most sample pages one edition shows. */
export const MAX_SAMPLE_PAGES = 20;
/** "Contents", "Chapter 1, p. 13". */
export const MAX_CAPTION_LENGTH = 60;
export const PAGE_TOO_LARGE = 'Pages can be up to 5 MB. Save it smaller and try again.';

/** An edition's sample page, in its place in the order. */
export interface SamplePage {
  id: string;
  /** In the covers bucket. */
  path: string;
  caption: string | null;
}

/** A video on YouTube; `tall` for a Short (upright, 9:16), else 16:9. */
export interface YouTubeVideo {
  id: string;
  tall: boolean;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'youtube-nocookie.com']);

/**
 * The YouTube video a link points to: youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/…, /embed/… or /live/…
 * (with www. or m., or neither); null for any other link.
 */
export function youtubeVideo(link: string): YouTubeVideo | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^(?:www|m)\./, '');
  const [, first = '', second = ''] = url.pathname.split('/');
  let id: string | null = null;
  let tall = false;
  if (host === 'youtu.be') id = first;
  else if (YOUTUBE_HOSTS.has(host)) {
    if (first === 'watch') id = url.searchParams.get('v');
    else if (first === 'shorts') [id, tall] = [second, true];
    else if (first === 'embed' || first === 'live') id = second;
  }
  return id && VIDEO_ID.test(id) ? { id, tall } : null;
}

/** The one link kept for a video, whichever form was pasted. */
export const videoLink = (v: YouTubeVideo) =>
  v.tall ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;

/**
 * The player, from YouTube's privacy-enhanced address (no cookies until it plays). It is loaded only when the shopper
 * taps Play, so it starts at once.
 */
export const videoEmbedUrl = (v: YouTubeVideo) =>
  `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1`;

export const VIDEO_LINK_PROBLEM = 'Paste a YouTube link, like youtube.com/watch?v=… or youtube.com/shorts/…';
