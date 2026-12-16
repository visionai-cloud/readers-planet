import type { PrismaClient } from '@rp/db';
import {
  orderRequestSchema,
  quoteRequestSchema,
  trackRequestSchema,
  type OrderRequest,
  type QuoteRequest,
  type TrackRequest,
} from '@rp/shared/checkout';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { CategoryCache } from '../catalog/categories';
import { customerOrder, placeOrder, quoteCart, trackOrder } from '../checkout/checkout';
import { ApiProblem } from '../errors';
import { addressKey, AttemptLimiter } from '../limiter';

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

  // Order numbers run in sequence, so a number and phone could be guessed. Misses are limited per client address
  // (generously: mobile networks put many customers behind one) and per order number (from any address). Each lookup
  // is counted before it runs, so lookups sent together can't all slip through; a correct one is given back.
  const byAddress = new AttemptLimiter({ max: 30, windowMs: 15 * 60 * 1000 });
  const byOrder = new AttemptLimiter({ max: 5, windowMs: 15 * 60 * 1000 });
  app.post('/orders/track', { schema: { body: trackRequestSchema } }, async (request) => {
    const { number, phone } = request.body as TrackRequest;
    const address = `ip:${addressKey(request.ip)}`;
    const target = `order:${number}`;
    if (byAddress.blocked(address) || byOrder.blocked(target) || !byAddress.take(address) || !byOrder.take(target)) {
      throw new ApiProblem(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many tries. Wait a few minutes, or message us on WhatsApp with your order number.',
      );
    }
    const order = await trackOrder(db, number, phone);
    if (!order) {
      throw new ApiProblem(
        404,
        'NOT_FOUND',
        'No order matches that number and phone. Check both against your order confirmation.',
      );
    }
    byAddress.giveBack(address);
    byOrder.giveBack(target);
    return order;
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
