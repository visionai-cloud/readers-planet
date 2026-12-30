// The home page's drawing comes as a still picture first; two short silent films follow it (public/art): the reader
// turning her pages, on a loop, and the drawing drawing itself, when asked for. They are exported from the approved
// drawing, so the still is the loop's first frame and nothing jumps when the film takes over.

/** Films are served for a year (next.config.ts): a changed film needs a new version here and in its file name. */
const VERSION = 'v1';
/** The films' sizes, in pixels (they are square). */
const SMALL = 760;
const LARGE = 1120;

/**
 * Whether the reader may move on this screen. Not for people who turn motion off, nor on a data saver or a slow
 * connection: the film weighs more than the rest of the first screen. Browsers that don't say (Safari) may play it.
 */
export const mayPlay = (screen: { reducedMotion: boolean; saveData?: boolean; effectiveType?: string }) =>
  !screen.reducedMotion && !screen.saveData && !/^(slow-2g|2g|3g)$/.test(screen.effectiveType ?? '');

/** The films for a picture `width` CSS pixels wide on a screen of this density. */
export function filmSources(width: number, density: number) {
  // A little softness doesn't show in a moving drawing: the small film serves pictures up to a tenth wider than it.
  const px = width * density > SMALL * 1.1 ? LARGE : SMALL;
  return {
    reading: `/art/library-reading-${px}-${VERSION}.mp4`,
    drawing: `/art/library-drawing-${px}-${VERSION}.mp4`,
  };
}
