/**
 * Covers. Books without a cover image get a typographic cover in one of these colour pairs, picked from the slug so
 * a book looks the same everywhere. Like cover art these are content colours, not interface tokens; covers.test.ts
 * checks each pair at 4.5:1 (the mockups' #c8553d was 4.06:1, so that one is darker here).
 */
export const COVER_PALETTE = [
  { bg: '#e9c46a', fg: '#1e2a38' },
  { bg: '#3d2c4e', fg: '#f1e4f3' },
  { bg: '#1f3a5f', fg: '#f4ebd9' },
  { bg: '#a8432f', fg: '#fff6e8' },
  { bg: '#2e5e4e', fg: '#efe7d3' },
  { bg: '#f1e9da', fg: '#2b2b2b' },
  { bg: '#8c2f39', fg: '#fbe9e7' },
  { bg: '#264653', fg: '#e9f1f2' },
  { bg: '#d4a373', fg: '#2a1e14' },
  { bg: '#5b7553', fg: '#f3f1e7' },
  { bg: '#1b1b1e', fg: '#f2c14e' },
  { bg: '#a8c5da', fg: '#12263a' },
] as const;

export function fallbackCover(slug: string): (typeof COVER_PALETTE)[number] {
  // FNV-1a: cheap and stable, and spreads similar slugs apart.
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) h = Math.imul(h ^ slug.charCodeAt(i), 0x01000193);
  return COVER_PALETTE[(h >>> 0) % COVER_PALETTE.length]!;
}

/**
 * Public URL of a stored cover. `base` is the covers bucket's public URL (COVERS_BASE_URL, set at build time); without
 * it, or without a stored cover, the book gets a fallback cover.
 */
export function coverUrl(path: string | null, base: string | undefined): string | null {
  if (!path || !base) return null;
  const segments = path.split('/').filter(Boolean).map(encodeURIComponent);
  return base.replace(/\/+$/, '') + '/' + segments.join('/');
}
