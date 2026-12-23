import type { PrismaClient } from '@rp/db';
import { couponInputSchema, type CouponInput } from '@rp/shared/coupons';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { createCoupon, deleteCoupon, listCoupons, updateCoupon } from '../orders/coupons';

const idParams = z.object({ id: z.uuid() });
type Id = z.infer<typeof idParams>;

/** Staff's discount codes, under /api/v1/admin (the staff guard runs first: routes/admin.ts). */
export const adminCouponRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/coupons', async () => listCoupons(db));

  app.post('/coupons', { schema: { body: couponInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createCoupon(db, request.body as CouponInput)),
  );

  app.patch('/coupons/:id', { schema: { params: idParams, body: couponInputSchema } }, async (request) =>
    updateCoupon(db, (request.params as Id).id, request.body as CouponInput),
  );

  app.delete('/coupons/:id', { schema: { params: idParams } }, async (request, reply) => {
    await deleteCoupon(db, (request.params as Id).id);
    return reply.status(204).send();
  });
};
