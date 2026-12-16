import type { SitemapIndexResponse, SitemapWorksResponse } from '@rp/shared/catalog';
import { apiGet } from '@/lib/api';
import { booksSitemap, pagesSitemap, parseSitemapFile, XML_HEADERS } from '@/lib/seo';
import { siteUrl } from '@/lib/site';

/** One sitemap file from the index: the store's pages, or one page of books. Unknown names and empty pages are 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const file = parseSitemapFile((await params).file);
  if (!file) return new Response('Not found', { status: 404 });
  if (file.kind === 'pages') {
    const index = await apiGet<SitemapIndexResponse>('v1/sitemap', { revalidate: 3600 });
    return new Response(pagesSitemap(index, siteUrl()), { headers: XML_HEADERS });
  }
  const { items } = await apiGet<SitemapWorksResponse>(`v1/sitemap/works?page=${file.page}`, { revalidate: 3600 });
  if (items.length === 0) return new Response('Not found', { status: 404 });
  return new Response(booksSitemap(items, siteUrl()), { headers: XML_HEADERS });
}
