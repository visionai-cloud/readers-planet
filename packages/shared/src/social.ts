// "From our shelves to your feed" on the home page: posts from the shop's Instagram, TikTok, YouTube or Facebook.
// Each is a picture kept in the store's own bucket (not an embed, so the page stays fast) that opens the post.
// No zod here: store pages import this file. The request schemas are in content.ts.

/** Posts the home page shows, the first in staff's order. */
export const SOCIAL_POSTS_SHOWN = 6;
/** Posts kept at once (the rest wait their turn below the first six). */
export const MAX_SOCIAL_POSTS = 24;
export const MAX_POST_LABEL = 80;
/** Where a post's picture is kept in the public covers bucket. */
export const SOCIAL_IMAGE_PATH = /^social\/[0-9a-f]{16}\.(?:jpg|png|webp)$/;
export const POST_IMAGE_TOO_LARGE = 'Pictures can be up to 5 MB. Save it smaller and try again.';

export interface SocialPost {
  id: string;
  /** In the covers bucket. */
  imagePath: string;
  url: string;
  label: string;
}

const NETWORKS = [
  { name: 'Instagram', hosts: ['instagram.com'] },
  { name: 'TikTok', hosts: ['tiktok.com'] },
  { name: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
  { name: 'Facebook', hosts: ['facebook.com', 'fb.watch'] },
] as const;
export type SocialNetwork = (typeof NETWORKS)[number]['name'];

/** The network a post is on, from its link (www., m. or any subdomain); null for any other site. */
export function socialNetwork(link: string): SocialNetwork | null {
  let host: string;
  try {
    host = new URL(link).hostname.toLowerCase();
  } catch {
    return null;
  }
  const network = NETWORKS.find((n) => n.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
  return network?.name ?? null;
}
