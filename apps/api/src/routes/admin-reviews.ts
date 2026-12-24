import type { PrismaClient } from '@rp/db';
import { adminReviewsQuerySchema, reviewReplySchema, type AdminReviewsQuery } from '@rp/shared/reviews';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { listAdminReviews, moderateReview, replyToReview } from '../reviews/reviews';

const idParams = z.object({ id: z.uuid() });
type Id = { id: string };

/**
 * Customers' reviews, for staff (the admin guard runs first: routes/admin.ts): the lists (waiting to be checked, low
 * ratings without a reply, published, rejected), publish or reject, and the shop's reply. The store's book pages follow
 * within a minute (their cache).
 */
export const adminReviewRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/reviews', { schema: { querystring: adminReviewsQuerySchema } }, async (request) =>
    listAdminReviews(db, request.query as AdminReviewsQuery),
  );
  app.post('/reviews/:id/publish', { schema: { params: idParams } }, async (request) =>
    moderateReview(db, (request.params as Id).id, 'PUBLISHED'),
  );
  app.post('/reviews/:id/reject', { schema: { params: idParams } }, async (request) =>
    moderateReview(db, (request.params as Id).id, 'REJECTED'),
  );
  app.put('/reviews/:id/reply', { schema: { params: idParams, body: reviewReplySchema } }, async (request) =>
    replyToReview(db, (request.params as Id).id, (request.body as { reply: string | null }).reply),
  );
};
