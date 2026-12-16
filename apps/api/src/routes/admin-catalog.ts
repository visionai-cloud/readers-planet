import type { PrismaClient } from '@rp/db';
import {
  adminWorksQuerySchema,
  contributorInputSchema,
  editionInputSchema,
  editionPatchSchema,
  lookupQuerySchema,
  publisherInputSchema,
  workInputSchema,
  workPatchSchema,
  type AdminWorksQuery,
  type EditionInput,
  type EditionPatch,
  type WorkInput,
  type WorkPatch,
} from '@rp/shared/catalog-admin';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  allCategories,
  createContributor,
  createEdition,
  createPublisher,
  createWork,
  findContributors,
  findPublishers,
  getAdminWork,
  listAdminWorks,
  updateEdition,
  updateWork,
} from '../catalog/admin';
import { ApiProblem } from '../errors';

const idParams = z.object({ id: z.uuid() });
type Id = { id: string };

/**
 * Staff's catalog editing, under /api/v1/admin/catalog (the admin guard runs first: routes/admin.ts). Every change
 * clears the category cache, so the store's category counts follow at once; the storefront's own cache (60 s) shows
 * other changes within a minute.
 */
export const adminCatalogRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  const changed = () => app.categoryCache.invalidate();

  app.get('/works', { schema: { querystring: adminWorksQuerySchema } }, async (request) =>
    listAdminWorks(db, request.query as AdminWorksQuery),
  );

  app.get('/works/:id', { schema: { params: idParams } }, async (request) => {
    const work = await getAdminWork(db, (request.params as Id).id);
    if (!work) throw new ApiProblem(404, 'NOT_FOUND', 'Book not found');
    return work;
  });

  app.post('/works', { schema: { body: workInputSchema } }, async (request, reply) => {
    const work = await createWork(db, request.body as WorkInput);
    changed();
    return reply.status(201).send(work);
  });

  app.patch('/works/:id', { schema: { params: idParams, body: workPatchSchema } }, async (request) => {
    const work = await updateWork(db, (request.params as Id).id, request.body as WorkPatch);
    changed();
    return work;
  });

  app.post(
    '/works/:id/editions',
    { schema: { params: idParams, body: editionInputSchema } },
    async (request, reply) => {
      const edition = await createEdition(db, (request.params as Id).id, request.body as EditionInput);
      changed();
      return reply.status(201).send(edition);
    },
  );

  app.patch('/editions/:id', { schema: { params: idParams, body: editionPatchSchema } }, async (request) => {
    const edition = await updateEdition(db, (request.params as Id).id, request.body as EditionPatch);
    changed();
    return edition;
  });

  app.get('/contributors', { schema: { querystring: lookupQuerySchema } }, async (request) => ({
    items: await findContributors(db, (request.query as { q: string }).q),
  }));

  app.post('/contributors', { schema: { body: contributorInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createContributor(db, request.body as z.infer<typeof contributorInputSchema>)),
  );

  app.get('/publishers', { schema: { querystring: lookupQuerySchema } }, async (request) => ({
    items: await findPublishers(db, (request.query as { q: string }).q),
  }));

  app.post('/publishers', { schema: { body: publisherInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createPublisher(db, request.body as z.infer<typeof publisherInputSchema>)),
  );

  app.get('/categories', async () => ({ categories: await allCategories(db) }));
};
