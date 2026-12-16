import type { SitemapIndexResponse } from '@rp/shared/catalog';
import { apiGet } from '@/lib/api';
import { sitemapIndexXml, XML_HEADERS } from '@/lib/seo';
import { siteUrl } from '@/lib/site';

/** The sitemap index, built at request time from the catalog (the build has no API), cached for an hour. */
export async function GET() {
  const index = await apiGet<SitemapIndexResponse>('v1/sitemap', { revalidate: 3600 });
  return new Response(sitemapIndexXml(siteUrl(), index.workPages), { headers: XML_HEADERS });
}
