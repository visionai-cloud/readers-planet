import type { PrismaClient } from '@rp/db';
import { distinctContributorsSchema, mergeContributorSchema } from '@rp/shared/duplicates';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { markDistinct, mergeContributors, possibleDuplicates } from '../catalog/duplicates';

const idParams = z.object({ id: z.uuid() });

/**
 * Possible duplicate people, under /api/v1/admin/catalog (staff only: routes/admin.ts): the pairs to look at, merging
 * one into the other, and saying two are different people (catalog/duplicates.ts).
 */
export const duplicateRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/contributors/duplicates', async () => ({ pairs: await possibleDuplicates(db) }));

  app.post(
    '/contributors/:id/merge',
    { schema: { params: idParams, body: mergeContributorSchema } },
    async (request) => {
      const { id } = request.params as z.infer<typeof idParams>;
      const { into } = request.body as z.infer<typeof mergeContributorSchema>;
      return { kept: await mergeContributors(db, id, into) };
    },
  );

  app.post('/contributors/distinct', { schema: { body: distinctContributorsSchema } }, async (request, reply) => {
    const { a, b } = request.body as z.infer<typeof distinctContributorsSchema>;
    await markDistinct(db, a, b);
    return reply.code(204).send();
  });
};
