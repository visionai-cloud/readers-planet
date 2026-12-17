import type { PrismaClient } from '@rp/db';
import { searchTerm } from '@rp/shared';
import { SLUG_PATTERN, type ListingCategory, type SearchSuggestions, type WorkListResponse } from '@rp/shared/catalog';
import { listQuerySchema, type ListQuery } from '@rp/shared/catalog-query';
import type { DeliveryZones } from '@rp/shared/checkout';
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { breadcrumbOf, buildTree, categoryCache, subtreeIds, type CategoryCache } from '../catalog/categories';
import { listWorks } from '../catalog/listing';
import { getContributor, suggestContributors } from '../catalog/contributors';
import { sitemapIndex, sitemapWorks } from '../catalog/sitemap';
import { getWork, movedWork } from '../catalog/work';

// Public catalog data changes when staff edit the catalog; a short cache keeps pages fast without going stale.
const CACHE = 'public, max-age=60';
const notFound = (reply: FastifyReply, message: string) =>
  reply.status(404).send({ error: { code: 'NOT_FOUND', message } });

/**
 * Public, read-only catalog routes under /api/v1. Categories and their counts come from a 60-second in-process
 * cache (pass `categories` to share one, e.g. with admin routes that must invalidate it after edits).
 */
export const catalogRoutes: FastifyPluginAsync<{ db: PrismaClient; categories?: CategoryCache }> = async (
  app,
  { db, categories = categoryCache(db) },
) => {
  // For the store's sitemap files; search engines read them rarely, so an hour's cache is plenty.
  const SITEMAP_CACHE = 'public, max-age=3600';
  app.get('/sitemap', async (_request, reply) => {
    const { visible, counts } = await categories.get();
    return reply.header('cache-control', SITEMAP_CACHE).send(await sitemapIndex(db, visible, counts));
  });

  app.get(
    '/sitemap/works',
    { schema: { querystring: z.object({ page: z.coerce.number().int().min(1).max(10_000) }) } },
    async (request, reply) => {
      const { visible } = await categories.get();
      const { page } = request.query as { page: number };
      return reply.header('cache-control', SITEMAP_CACHE).send(await sitemapWorks(db, visible, page));
    },
  );

  // Delivery rates by zone, as staff set them: the delivery page.
  app.get('/delivery-zones', async (_request, reply) => {
    const zones = await db.shippingZone.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        name: true,
        cities: true,
        firstKgPaisa: true,
        extraKgPaisa: true,
        freeOverPaisa: true,
        codAllowed: true,
        etaMinDays: true,
        etaMaxDays: true,
      },
    });
    return reply.header('cache-control', CACHE).send({ zones } satisfies DeliveryZones);
  });

  app.get('/categories', async (_request, reply) => {
    const { visible, counts } = await categories.get();
    return reply.header('cache-control', CACHE).send({ categories: buildTree(visible, counts) });
  });

  app.get('/works', { schema: { querystring: listQuerySchema } }, async (request, reply) => {
    const q = request.query as ListQuery;
    const { visible, counts } = await categories.get();
    const current = q.category ? visible.find((c) => c.path === q.category) : undefined;
    if (q.category && !current) return notFound(reply, `Category ${q.category} not found`);

    const result = await listWorks(db, q, current ? subtreeIds(visible, current.path) : visible.map((c) => c.id));
    // Past the last page is a missing page (404), so search engines never index empty category pages.
    if (q.page > 1 && q.page > (result.pageCount ?? 0)) return notFound(reply, `Page ${q.page} not found`);
    const category: ListingCategory | undefined = current && {
      path: current.path,
      name: current.name,
      nameUr: current.nameUr,
      breadcrumb: breadcrumbOf(visible, current.path),
      children: visible
        .filter((c) => c.parentId === current.id)
        .map((c) => ({ path: c.path, name: c.name, nameUr: c.nameUr, workCount: counts.get(c.id) ?? 0 })),
    };
    const body: WorkListResponse = { ...result, ...(category ? { category } : {}) };
    return reply.header('cache-control', CACHE).send(body);
  });

  app.get(
    '/works/:slug',
    { schema: { params: z.object({ slug: z.string().regex(SLUG_PATTERN).max(200) }) } },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const { visible } = await categories.get();
      const work = await getWork(db, slug, visible);
      if (!work) {
        // An old address (staff changed the book's slug): send browsers and search engines to the new one for good.
        const moved = await movedWork(db, slug, visible);
        if (!moved) return notFound(reply, `Book ${slug} not found`);
        return reply
          .status(301)
          .header('location', `/api/v1/works/${moved}`)
          .header('cache-control', CACHE)
          .send({ error: { code: 'MOVED', message: `Book ${slug} is now at ${moved}`, slug: moved } });
      }
      return reply.header('cache-control', CACHE).send(work);
    },
  );

  // Suggestions while typing: a few books (same matching and ranking as the full search) and matching authors.
  app.get(
    '/search/suggest',
    { schema: { querystring: z.object({ q: z.string().trim().min(2).max(100) }) } },
    async (request, reply) => {
      const { q } = request.query as { q: string };
      const { visible } = await categories.get();
      const ids = visible.map((c) => c.id);
      const search = searchTerm(q);
      const [works, authors] = await Promise.all([
        listWorks(db, { q, sort: 'relevance', page: 1, pageSize: 6, facets: false }, ids, { search, withTotal: false }),
        suggestContributors(db, search, ids),
      ]);
      const body: SearchSuggestions = {
        // Everything a card has, except the edition count.
        works: works.items.map(({ editionCount: _, ...work }) => work),
        authors,
      };
      return reply.header('cache-control', CACHE).send(body);
    },
  );

  app.get(
    '/contributors/:slug',
    { schema: { params: z.object({ slug: z.string().regex(SLUG_PATTERN).max(200) }) } },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const { visible } = await categories.get();
      const person = await getContributor(
        db,
        slug,
        visible.map((c) => c.id),
      );
      if (!person) return notFound(reply, `Author ${slug} not found`);
      return reply.header('cache-control', CACHE).send(person);
    },
  );
};
