import type { COVER_MEDIA_TYPES } from '@rp/shared/catalog-admin';
import { ApiProblem } from '../errors';
import { contentHash, fileExtension, supabaseBucket } from '../storage';

// Book covers in Supabase Storage's public `covers` bucket (5 MB, JPEG/PNG/WebP). The API uploads with the server key;
// browsers never hold it. The web app shows covers from the bucket's public URL (COVERS_BASE_URL).

export type ImageKind = 'jpeg' | 'png' | 'webp';
/** Typed by the shared list, so a type added there must be added here too. */
export const COVER_TYPES: Record<ImageKind, (typeof COVER_MEDIA_TYPES)[number]> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** The image type from the file's first bytes; null for anything else (SVG, GIF, a renamed file). */
export function imageKind(file: Buffer): ImageKind | null {
  if (file.length >= 3 && file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff) return 'jpeg';
  if (file.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (file.toString('latin1', 0, 4) === 'RIFF' && file.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/**
 * `editions/<id>/<hash>.jpg`: named by its content, so a new image gets a new address and no cache (browsers,
 * Cloudflare, Next's image optimiser) can keep showing the old one.
 */
export function coverPathFor(editionId: string, file: Buffer, kind: ImageKind): string {
  const hash = contentHash(file);
  return `editions/${editionId}/${hash}.${fileExtension(kind)}`;
}

/** `authors/<id>/<hash>.jpg`, an author's photo in the same bucket, named by its content as covers are. */
export function photoPathFor(contributorId: string, file: Buffer, kind: ImageKind): string {
  return `authors/${contributorId}/${contentHash(file)}.${fileExtension(kind)}`;
}

export interface CoverStore {
  put(path: string, body: Buffer, contentType: string): Promise<void>;
  remove(path: string): Promise<void>;
}

/** The public `covers` bucket (see storage.ts). */
export function supabaseCoverStore({
  url,
  serviceKey,
  bucket = 'covers',
  fetchImpl = fetch,
}: {
  url: string;
  serviceKey: string;
  bucket?: string;
  fetchImpl?: typeof fetch;
}): CoverStore {
  // The path changes with the image, so a stored file never changes; but a removed one should stop being served soon
  // (caches, Next's image optimiser follow this), so a day rather than a year.
  const { put, remove } = supabaseBucket({ url, serviceKey, bucket, cacheControl: 'max-age=86400', fetchImpl });
  return { put, remove };
}

/** Where storage isn't configured (tests, a local API without the Supabase key): uploads say so. */
export const unavailableCoverStore: CoverStore = {
  async put() {
    throw new ApiProblem(503, 'COVERS_UNAVAILABLE', 'Cover upload isn’t set up on this server.');
  },
  // Nothing was ever stored here.
  async remove() {},
};
