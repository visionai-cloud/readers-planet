import type { WorkDetail } from '@rp/shared/catalog';
import { videoEmbedUrl, youtubeVideo } from '@rp/shared/look-inside';
import { coverUrl } from './covers';

// Look inside on the store: an edition's sample pages and its flip-through video (shared/look-inside.ts).

export interface LookInsidePage {
  id: string;
  src: string;
  caption: string | null;
}
export interface LookInsideVideo {
  embedUrl: string;
  /** A Short: upright (9:16). */
  tall: boolean;
}
export interface LookInside {
  pages: LookInsidePage[];
  video: LookInsideVideo | null;
}

/**
 * What an edition's Look inside shows: its pages at their addresses in the covers bucket (none where it isn't set up,
 * as with covers) and its video; null when there is neither.
 */
export function lookInsideOf(
  edition: Pick<WorkDetail['editions'][number], 'samplePages' | 'videoUrl'>,
  base: string | undefined,
): LookInside | null {
  const pages = edition.samplePages.flatMap((p) => {
    const src = coverUrl(p.path, base);
    return src ? [{ id: p.id, src, caption: p.caption }] : [];
  });
  const found = edition.videoUrl ? youtubeVideo(edition.videoUrl) : null;
  const video = found && { embedUrl: videoEmbedUrl(found), tall: found.tall };
  return pages.length || video ? { pages, video } : null;
}

/** "12 sample pages". */
export const samplePagesLabel = (n: number) => `${n} sample page${n === 1 ? '' : 's'}`;

/** A page as the viewer and screen readers name it: "Contents, page 1 of 12", or "Page 3 of 12". */
export const pageName = (page: { caption: string | null }, i: number, count: number) =>
  page.caption ? `${page.caption}, page ${i + 1} of ${count}` : `Page ${i + 1} of ${count}`;

/** The way in from elsewhere (Quick view): "Look inside (12 pages)", or the video when there are no pages. */
export const lookInsideLink = (look: LookInside) =>
  look.pages.length
    ? `Look inside (${look.pages.length} page${look.pages.length === 1 ? '' : 's'})`
    : 'Watch the flip-through video';
