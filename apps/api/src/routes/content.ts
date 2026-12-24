import type { PrismaClient } from '@rp/db';
import { bookRequestSchema } from '@rp/shared/content';
import type { FastifyPluginAsync } from 'fastify';
import { addressKey } from '../client-address';
import { publishedPage, storeContent, takeBookRequest } from '../content/content';
import { socialPosts } from '../content/social';

/**
 * The store's own content, under /api/v1: its details, published help pages and social posts (cached a minute, like
 * the catalog), and the request-a-book form.
 */
export const contentRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/store', async (_request, reply) =>
    reply.header('cache-control', 'public, max-age=60').send(await storeContent(db)),
  );

  // The home page's feed: the first six posts, in staff's order.
  app.get('/social', async (_request, reply) =>
    reply.header('cache-control', 'public, max-age=60').send({ posts: await socialPosts(db, { shown: true }) }),
  );

  // Any address: one that isn't a published page is a 404 (publishedPage only knows the store's own slugs).
  app.get('/pages/:slug', async (request, reply) => {
    const page = await publishedPage(db, (request.params as { slug: string }).slug);
    if (!page) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Page not found' } });
    return reply.header('cache-control', 'public, max-age=60').send(page);
  });

  app.post('/book-requests', { schema: { body: bookRequestSchema } }, async (request, reply) => {
    await takeBookRequest(db, request.body as Parameters<typeof takeBookRequest>[1], addressKey(request.ip));
    return reply.status(201).header('cache-control', 'no-store').send({ ok: true });
  });
};
