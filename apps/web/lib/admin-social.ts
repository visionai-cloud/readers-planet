import { COVER_TOO_LARGE } from '@rp/shared/catalog-admin';
import { POST_LINK_PROBLEM } from '@rp/shared/content';
import { POST_IMAGE_TOO_LARGE, SOCIAL_POSTS_SHOWN, socialNetwork } from '@rp/shared/social';
import { coverFileProblem } from './admin-books';

// The home page's social posts in the admin (components/admin/social).

/** Why a chosen picture can't be uploaded, or null: the same rules as covers (JPEG, PNG or WebP, up to 5 MB). */
export function postImageProblem(file: { type: string; size: number }): string | null {
  const problem = coverFileProblem(file);
  return problem === COVER_TOO_LARGE ? POST_IMAGE_TOO_LARGE : problem;
}

/** What's wrong with a post's link, or null: https, on Instagram, TikTok, YouTube or Facebook (as the API checks). */
export function postLinkProblem(link: string): string | null {
  const url = link.trim();
  return url.startsWith('https://') && socialNetwork(url) ? null : POST_LINK_PROBLEM;
}

/** Whether the home page shows a post, by its place in the list. */
export const postPlace = (i: number) =>
  i < SOCIAL_POSTS_SHOWN ? 'On the home page' : 'Waiting: shows when one above goes';
