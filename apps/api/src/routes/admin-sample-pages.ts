import type { PrismaClient } from '@rp/db';
import {
  COVER_MEDIA_TYPES,
  editionVideoSchema,
  MAX_COVER_BYTES,
  samplePagePatchSchema,
  samplePagesOrderSchema,
} from '@rp/shared/catalog-admin';
import { PAGE_TOO_LARGE } from '@rp/shared/look-inside';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { imageKind, type CoverStore } from '../catalog/covers';
import {
  addSamplePage,
  captionSamplePage,
  orderSamplePages,
  removeSamplePage,
  setEditionVideo,
} from '../catalog/sample-pages';
import { ApiProblem } from '../errors';

const editionParams = z.object({ id: z.uuid() });
const pageParams = z.object({ id: z.uuid(), pageId: z.uuid() });

/**
 * Look inside, under /api/v1/admin/catalog/editions/:id (staff only: routes/admin.ts). Sample pages: POST an image
 * (JPEG, PNG or WebP, up to 5 MB, its type read from its bytes as for covers) to add it at the end; caption, order or
 * remove them. The flip-through video: PUT a YouTube link, or null. Every answer is the edition's pages (or video) as
 * they now are. Like covers, these don't change what the store lists: the category cache is left alone.
 */
export const samplePageRoutes: FastifyPluginAsync<{ db: PrismaClient; covers: CoverStore }> = async (
  app,
  { db, covers },
) => {
  // Images (or bytes of unknown type) in this scope, as for covers; the other routes here take JSON.
  app.addContentTypeParser(
    [...COVER_MEDIA_TYPES, 'application/octet-stream'],
    { parseAs: 'buffer' },
    (_r, body, done) => done(null, body),
  );

  app.post(
    '/editions/:id/pages',
    { schema: { params: editionParams }, bodyLimit: MAX_COVER_BYTES, config: { tooLargeMessage: PAGE_TOO_LARGE } },
    async (request, reply) => {
      const { id } = request.params as z.infer<typeof editionParams>;
      const file = Buffer.isBuffer(request.body) ? request.body : null;
      const kind = file && imageKind(file);
      if (!file || !kind) throw new ApiProblem(400, 'NOT_AN_IMAGE', 'This file isn’t a JPEG, PNG or WebP image.');
      reply.code(201);
      return { pages: await addSamplePage(db, covers, id, file, kind) };
    },
  );

  app.patch(
    '/editions/:id/pages/:pageId',
    { schema: { params: pageParams, body: samplePagePatchSchema } },
    async (request) => {
      const { id, pageId } = request.params as z.infer<typeof pageParams>;
      const { caption } = request.body as z.infer<typeof samplePagePatchSchema>;
      return { pages: await captionSamplePage(db, id, pageId, caption) };
    },
  );

  app.put(
    '/editions/:id/pages/order',
    { schema: { params: editionParams, body: samplePagesOrderSchema } },
    async (request) => {
      const { id } = request.params as z.infer<typeof editionParams>;
      const { ids } = request.body as z.infer<typeof samplePagesOrderSchema>;
      return { pages: await orderSamplePages(db, id, ids) };
    },
  );

  app.delete('/editions/:id/pages/:pageId', { schema: { params: pageParams } }, async (request) => {
    const { id, pageId } = request.params as z.infer<typeof pageParams>;
    return { pages: await removeSamplePage(db, covers, id, pageId, request.log) };
  });

  app.put('/editions/:id/video', { schema: { params: editionParams, body: editionVideoSchema } }, async (request) => {
    const { id } = request.params as z.infer<typeof editionParams>;
    const { videoUrl } = request.body as z.infer<typeof editionVideoSchema>;
    return setEditionVideo(db, id, videoUrl);
  });
};
