type Env = Record<string, string | undefined>;

/**
 * The public origin (SITE_URL, e.g. https://readersplanet.pk), for absolute URLs in canonical links and structured
 * data. Read at request time; deriving it from the request's Host header would let a forged header into cached pages.
 */
export function siteUrl(env: Env = process.env): string {
  return (env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

/** Called at startup (instrumentation.ts): production needs a real origin, or every canonical link would be wrong. */
export function checkSiteConfig(env: Env = process.env): void {
  if (env.NODE_ENV !== 'production') return;
  const raw = env.SITE_URL ?? '';
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.pathname.replace(/\/+$/, '') !== '') {
    throw new Error(`SITE_URL must be the site's origin, like https://readersplanet.pk (got "${raw}")`);
  }
  // Local addresses are right for local production builds (Compose, CI), which are never indexed; a site open to
  // search engines with one would publish localhost links.
  if (env.ALLOW_INDEXING === 'true' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error(`SITE_URL is a local address (${raw}) but ALLOW_INDEXING is on: set the real domain`);
  }
}

/** schema.org BreadcrumbList for a trail of pages, root first. */
export function breadcrumbJsonLd(origin: string, trail: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: t.name,
      item: new URL(t.path, origin).toString(),
    })),
  };
}

/** JSON for a <script type="application/ld+json">: `<` is escaped, so text from the catalog can't end the script. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
