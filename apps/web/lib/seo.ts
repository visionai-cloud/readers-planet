import type { SitemapResponse } from '@rp/shared/catalog';
import type { MetadataRoute } from 'next';
import { authorHref, bookHref, categoryHref } from './routes';

/**
 * robots.txt. Until indexing is switched on (ALLOW_INDEXING), crawlers are kept out entirely, as every page's own
 * robots meta already says; then the store is open, the admin and the API are not, and the sitemap is announced.
 */
export function robotsFor(allowIndexing: boolean, origin: string): MetadataRoute.Robots {
  if (!allowIndexing) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] },
    sitemap: `${origin}/sitemap.xml`,
  };
}

/** sitemap.xml: the home page, all books, then every page the catalog API says shoppers can open. */
export function sitemapFor(data: SitemapResponse, origin: string): MetadataRoute.Sitemap {
  const url = (path: string) => new URL(path, origin).toString();
  return [
    { url: url('/'), changeFrequency: 'daily', priority: 1 },
    { url: url('/books'), changeFrequency: 'daily', priority: 0.8 },
    ...data.categories.map((c) => ({
      url: url(categoryHref(c.path)),
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...data.works.map((w) => ({ url: url(bookHref(w.slug)), lastModified: w.updatedAt, priority: 0.6 })),
    ...data.authors.map((a) => ({ url: url(authorHref(a.slug)), priority: 0.5 })),
  ];
}
