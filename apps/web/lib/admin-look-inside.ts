import { COVER_TOO_LARGE } from '@rp/shared/catalog-admin';
import { PAGE_TOO_LARGE, VIDEO_LINK_PROBLEM, youtubeVideo } from '@rp/shared/look-inside';
import { coverFileProblem } from './admin-books';

// Look inside in the edition editor: sample pages and the flip-through video (components/admin/books/look-inside-field).

/** Why a chosen page image can't be uploaded, or null: the same rules as covers (JPEG, PNG or WebP, up to 5 MB). */
export function pageFileProblem(file: { type: string; size: number }): string | null {
  const problem = coverFileProblem(file);
  return problem === COVER_TOO_LARGE ? PAGE_TOO_LARGE : problem;
}

/** What's wrong with a pasted video link, or null: a YouTube link, or blank to take the video off. */
export const videoLinkProblem = (link: string): string | null =>
  !link.trim() || youtubeVideo(link) ? null : VIDEO_LINK_PROBLEM;

/** The pages with one moved a place earlier (-1) or later (1); null when it is already at that end. */
export function moved<T>(items: readonly T[], at: number, by: -1 | 1): T[] | null {
  const to = at + by;
  if (to < 0 || to >= items.length) return null;
  const next = [...items];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}

/** "3 pages added.", "2 of 3 pages added."; null when none went in (the problems say why). */
export function addedMessage(added: number, tried: number): string | null {
  if (!added) return null;
  if (added === tried) return added === 1 ? 'Page added.' : `${added} pages added.`;
  return `${added} of ${tried} pages added.`;
}
