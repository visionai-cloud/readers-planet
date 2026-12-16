import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { robotsFor } from '@/lib/seo';
import { siteUrl } from '@/lib/site';

/** robots.txt, from the running server's settings (not the build's). */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  return robotsFor(process.env.ALLOW_INDEXING === 'true', siteUrl());
}
