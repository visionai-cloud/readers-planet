import type { PrismaClient } from '@rp/db';
import { listQuerySchema, type ListQuery } from '@rp/shared';
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { buildTree, isWithin, subtreeIds, visibleCategories, workCounts } from '../catalog/categories';
import { listWorks } from '../catalog/listing';
import { getWork } from '../catalog/work';

// Public catalog data changes when staff edit the catalog; a short cache keeps pages fast without going stale.
const CACHE = 'public, max-age=60';
const notFound = (reply: FastifyReply, message: string) =>
  reply.status(404).send({ error: { code: 'NOT_FOUND', message } });

/** Public, read-only catalog routes under /api/v1. */
export const catalogRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/categories', async (_request, reply) => {
    const visible = await visibleCategories(db);
    const counts = await workCounts(db, visible);
    return reply.header('cache-control', CACHE).send({ categories: buildTree(visible, counts) });
  });

  app.get('/works', { schema: { querystring: listQuerySchema } }, async (request, reply) => {
    const q = request.query as ListQuery;
    const visible = await visibleCategories(db);
    let category = null;
    let scope = visible.map((c) => c.id);
    if (q.category) {
      const current = visible.find((c) => c.path === q.category);
      if (!current) return notFound(reply, `Category ${q.category} not found`);
      scope = subtreeIds(visible, current.path);
      const counts = await workCounts(
        db,
        visible.filter((c) => isWithin(c.path, current.path)),
      );
      category = {
        path: current.path,
        name: current.name,
        nameUr: current.nameUr,
        breadcrumb: visible.filter((c) => isWithin(current.path, c.path)).map((c) => ({ path: c.path, name: c.name })),
        children: visible
          .filter((c) => c.parentId === current.id)
          .map((c) => ({ path: c.path, name: c.name, nameUr: c.nameUr, workCount: counts.get(c.id) ?? 0 })),
      };
    }
    const result = await listWorks(db, q, scope);
    return reply.header('cache-control', CACHE).send({ ...result, ...(category ? { category } : {}) });
  });

  app.get(
    '/works/:slug',
    {
      schema: {
        params: z.object({
          slug: z
            .string()
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
            .max(200),
        }),
      },
    },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const work = await getWork(db, slug, await visibleCategories(db));
      if (!work) return notFound(reply, `Book ${slug} not found`);
      return reply.header('cache-control', CACHE).send(work);
    },
  );
};
