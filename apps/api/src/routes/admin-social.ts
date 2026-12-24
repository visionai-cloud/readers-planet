import type { PrismaClient } from '@rp/db';
import { COVER_MEDIA_TYPES, MAX_COVER_BYTES } from '@rp/shared/catalog-admin';
import { socialPostInputSchema, socialPostPatchSchema, socialPostsOrderSchema } from '@rp/shared/content';
import { POST_IMAGE_TOO_LARGE } from '@rp/shared/social';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { imageKind, unavailableCoverStore, type CoverStore } from '../catalog/covers';
import {
  addSocialPost,
  orderSocialPosts,
  removeSocialPost,
  socialPosts,
  storeSocialImage,
  updateSocialPost,
} from '../content/social';
import { ApiProblem } from '../errors';

const idParams = z.object({ id: z.uuid() });

/**
 * The home page's social posts, under /api/v1/admin/social (staff only: routes/admin.ts). A post's picture is
 * uploaded first (POST /images: the image itself, JPEG, PNG or WebP up to 5 MB, its type read from its bytes as for
 * covers), then the post is added with its link and label. Every change answers the posts as they now are, in order.
 */
export const adminSocialRoutes: FastifyPluginAsync<{ db: PrismaClient; covers?: CoverStore }> = async (
  app,
  { db, covers = unavailableCoverStore },
) => {
  // Images (or bytes of unknown type) for the upload only; the other routes take JSON.
  app.addContentTypeParser(
    [...COVER_MEDIA_TYPES, 'application/octet-stream'],
    { parseAs: 'buffer' },
    (_r, body, done) => done(null, body),
  );

  app.get('/', async () => ({ posts: await socialPosts(db) }));

  app.post(
    '/images',
    { bodyLimit: MAX_COVER_BYTES, config: { tooLargeMessage: POST_IMAGE_TOO_LARGE } },
    async (request, reply) => {
      const file = Buffer.isBuffer(request.body) ? request.body : null;
      const kind = file && imageKind(file);
      if (!file || !kind) throw new ApiProblem(400, 'NOT_AN_IMAGE', 'This file isn’t a JPEG, PNG or WebP image.');
      reply.code(201);
      return storeSocialImage(covers, file, kind);
    },
  );

  app.post('/', { schema: { body: socialPostInputSchema } }, async (request, reply) => {
    reply.code(201);
    return { posts: await addSocialPost(db, request.body as z.infer<typeof socialPostInputSchema>) };
  });

  app.put('/order', { schema: { body: socialPostsOrderSchema } }, async (request) => ({
    posts: await orderSocialPosts(db, (request.body as z.infer<typeof socialPostsOrderSchema>).ids),
  }));

  app.patch('/:id', { schema: { params: idParams, body: socialPostPatchSchema } }, async (request) => ({
    posts: await updateSocialPost(
      db,
      (request.params as z.infer<typeof idParams>).id,
      request.body as z.infer<typeof socialPostPatchSchema>,
    ),
  }));

  app.delete('/:id', { schema: { params: idParams } }, async (request) => ({
    posts: await removeSocialPost(db, covers, (request.params as z.infer<typeof idParams>).id, request.log),
  }));
};
