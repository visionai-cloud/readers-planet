// The book on its page: a 3D book you turn round and, when staff added sample pages, open. This decides which page is
// on which leaf, what to call what is open, and which side a drag leaves up.

/** One side of a leaf: a sample page (its place among them), or one of the book's own. */
export type Face = number | 'title' | 'blank' | 'end';

/**
 * Every page in reading order, for `count` sample pages. Even places are right-hand pages: the title page is the
 * first, and the last one, saying the sample is over, lies on the back cover.
 */
export function bookFaces(count: number): Face[] {
  const pages = [...Array(count).keys()];
  return ['title', ...(count % 2 === 0 ? (['blank'] as const) : []), ...pages, 'end'];
}

/** How many leaves turn. With `n` turned, spread `n` is open: the back of leaf `n - 1` and the front of leaf `n`. */
export const leavesOf = (faces: Face[]) => (faces.length - 1) / 2;

/** The sample pages open at a spread, first to last. */
export const shownAt = (faces: Face[], spread: number): number[] =>
  [faces[spread * 2 - 1], faces[spread * 2]].filter((f): f is number => typeof f === 'number');

/** The spread a sample page is on. */
export const spreadWithPage = (faces: Face[], page: number) => Math.ceil(faces.indexOf(page) / 2);

/** What is open, in words: "Title page", "Contents, page 1 of 12", "Pages 2 and 3 of 12". */
export function spreadName(faces: Face[], spread: number, pages: { caption: string | null }[]): string {
  if (spread === 0) return 'Title page';
  const shown = shownAt(faces, spread);
  const numbers = shown.map((p) => p + 1).join(' and ');
  const where = `${shown.length === 1 ? 'page' : 'pages'} ${numbers} of ${pages.length}`;
  const caption = pages[shown[0]!]!.caption;
  return caption ? `${caption}, ${where}` : where.charAt(0).toUpperCase() + where.slice(1);
}

/** A drag of this many pixels turns the book over; a flick needs less, if it is quick (pixels a millisecond). */
const FAR = 70;
const FLICK = 20;
const QUICK = 0.4;

/**
 * Which side is up after a drag, counted in half turns: even numbers are the front, odd ones the back. `from` is the
 * side it started on, `turned` how many degrees it has turned since, `moved` and `speed` the finger's.
 */
export function settle(drag: { from: number; turned: number; moved: number; speed: number }): number {
  const { from, turned, moved, speed } = drag;
  const nearest = from + Math.round(turned / 180);
  if (nearest !== from) return nearest;
  const flicked = Math.abs(moved) > FLICK && Math.abs(speed) > QUICK && speed * moved > 0;
  return Math.abs(moved) > FAR || flicked ? from + Math.sign(moved) : from;
}
