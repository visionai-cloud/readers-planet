import type { SitemapIndexResponse, SitemapWorksResponse } from '@rp/shared/catalog';
import type { MetadataRoute } from 'next';
import { authorHref, bookHref, categoryHref } from './routes';

/**
 * robots.txt. Crawlers may always read the store's pages: before launch every page says noindex itself (layout.tsx),
 * and a crawler blocked here would never see that. The admin and the API stay out; the sitemap is announced once
 * indexing is switched on (ALLOW_INDEXING).
 */
export function robotsFor(allowIndexing: boolean, origin: string): MetadataRoute.Robots {
  const rules = { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/account'] };
  return allowIndexing ? { rules, sitemap: `${origin}/sitemap.xml` } : { rules };
}

/** Headers of every sitemap file: search engines read them rarely, so an hour's cache is plenty. */
export const XML_HEADERS = {
  'content-type': 'application/xml; charset=utf-8',
  'cache-control': 'public, max-age=3600',
};

const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const urlset = (entries: { loc: string; lastmod?: string }[]) =>
  `${XML}<urlset ${NS}>` +
  entries
    .map((e) => `<url><loc>${escape(e.loc)}</loc>${e.lastmod ? `<lastmod>${escape(e.lastmod)}</lastmod>` : ''}</url>`)
    .join('') +
  '</urlset>';

/**
 * /sitemap.xml: an index of the pages file and one file per page of books (each well under the format's 50,000
 * URLs), so the sitemap grows with the catalog.
 */
export function sitemapIndexXml(origin: string, workPages: number): string {
  const files = ['pages.xml', ...Array.from({ length: workPages }, (_, i) => `books-${i + 1}.xml`)];
  return (
    `${XML}<sitemapindex ${NS}>` +
    files.map((f) => `<sitemap><loc>${escape(`${origin}/sitemaps/${f}`)}</loc></sitemap>`).join('') +
    '</sitemapindex>'
  );
}

/** /sitemaps/pages.xml: the home page, all books, delivery, categories with books, and authors. */
export function pagesSitemap(data: SitemapIndexResponse, origin: string): string {
  const url = (path: string) => new URL(path, origin).toString();
  return urlset([
    { loc: url('/') },
    { loc: url('/books') },
    { loc: url('/delivery') },
    ...data.categories.map((c) => ({ loc: url(categoryHref(c.path)) })),
    ...data.authors.map((a) => ({ loc: url(authorHref(a.slug)) })),
  ]);
}

/** /sitemaps/books-N.xml: one page of books, each with when it last changed. */
export function booksSitemap(items: SitemapWorksResponse['items'], origin: string): string {
  return urlset(items.map((w) => ({ loc: new URL(bookHref(w.slug), origin).toString(), lastmod: w.updatedAt })));
}

/** Which sitemap file a name asks for (`pages.xml`, `books-3.xml`), or null. Pages match the API's limit. */
export function parseSitemapFile(name: string): { kind: 'pages' } | { kind: 'books'; page: number } | null {
  if (name === 'pages.xml') return { kind: 'pages' };
  const m = /^books-([1-9]\d{0,4})\.xml$/.exec(name);
  const page = m ? Number(m[1]) : 0;
  return page >= 1 && page <= 10_000 ? { kind: 'books', page } : null;
}
