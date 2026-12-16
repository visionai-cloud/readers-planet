import type { PrismaClient } from '@rp/db';
import { orderRequestSchema, quoteRequestSchema, type OrderRequest, type QuoteRequest } from '@rp/shared/checkout';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { CategoryCache } from '../catalog/categories';
import { customerOrder, placeOrder, quoteCart } from '../checkout/checkout';

/**
 * The cart and checkout under /api/v1: no sign-in (guest checkout). Answers are never cached: they carry today's
 * prices and stock, or a customer's order.
 */
export const checkoutRoutes: FastifyPluginAsync<{
  db: PrismaClient;
  categories: CategoryCache;
  /** Signs order links (the app's auth secret). */
  secret: string;
}> = async (app, { db, categories, secret }) => {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.post('/checkout/quote', { schema: { body: quoteRequestSchema } }, async (request) => {
    const { visible } = await categories.get();
    return quoteCart(db, visible, request.body as QuoteRequest);
  });

  app.post('/orders', { schema: { body: orderRequestSchema } }, async (request, reply) => {
    const { visible } = await categories.get();
    const { created, order } = await placeOrder(db, visible, request.body as OrderRequest, {
      clientIp: request.ip,
      secret,
    });
    return reply.status(created ? 201 : 200).send(order);
  });

  app.get(
    '/orders/:number',
    {
      schema: {
        params: z.object({ number: z.coerce.number().int().min(1).max(2_000_000_000) }),
        querystring: z.object({ token: z.string().min(1).max(100) }),
      },
    },
    async (request, reply) => {
      const { number } = request.params as { number: number };
      const { token } = request.query as { token: string };
      const order = await customerOrder(db, number, token);
      if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
      return order;
    },
  );
};
