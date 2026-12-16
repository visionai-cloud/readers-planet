import type { SitemapResponse } from '@rp/shared/catalog';
import type { MetadataRoute } from 'next';
import { apiGet } from '@/lib/api';
import { sitemapFor } from '@/lib/seo';
import { siteUrl } from '@/lib/site';

/** sitemap.xml, built at request time from the catalog (the build has no API), cached for an hour. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapFor(await apiGet<SitemapResponse>('v1/sitemap', { revalidate: 3600 }), siteUrl());
}
