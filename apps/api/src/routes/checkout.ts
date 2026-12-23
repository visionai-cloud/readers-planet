import type { PrismaClient } from '@rp/db';
import {
  orderRequestSchema,
  quoteRequestSchema,
  trackRequestSchema,
  type CheckoutQuote,
  type OrderRequest,
  type QuoteRequest,
  type TrackRequest,
} from '@rp/shared/checkout';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { CategoryCache } from '../catalog/categories';
import { TOO_MANY_CODES, UNKNOWN_CODE, USED_BY_NUMBER } from '@rp/shared/coupons';
import { MAX_RECEIPT_BYTES, RECEIPT_MEDIA_TYPES, RECEIPT_TOO_LARGE } from '@rp/shared/payments';
import { customerOrder, orderByLink, placeOrder, quoteCart, trackOrder } from '../checkout/checkout';
import { activeBankAccounts, takeReceipt } from '../payments/payments';
import { unavailableReceiptStore, type ReceiptStore } from '../storage';
import { ApiProblem } from '../errors';
import { countAttempt, giveBack } from '../attempts';
import { addressKey } from '../client-address';

/**
 * The cart and checkout under /api/v1: no sign-in (guest checkout). Answers are never cached: they carry today's
 * prices and stock, or a customer's order.
 */
const orderParams = z.object({ number: z.coerce.number().int().min(1).max(2_000_000_000) });
const tokenQuery = z.object({ token: z.string().min(1).max(100) });

export const checkoutRoutes: FastifyPluginAsync<{
  db: PrismaClient;
  categories: CategoryCache;
  /** Signs order links (the app's auth secret). */
  secret: string;
  receipts?: ReceiptStore;
  /** The signed-in customer, if any (routes/account.ts): their orders show in their account. */
  customer?: (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string } | null>;
}> = async (app, { db, categories, secret, receipts = unavailableReceiptStore, customer }) => {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  // Discount codes can be guessed: codes the shop doesn't have (or has switched off) are limited per client address,
  // generously (mobile networks put many customers behind one), in the quote and in orders alike. A check is counted
  // before it runs and given back when the code exists, so customers sharing an address don't use up each other's tries.
  const CODE_WINDOW = 60 * 60 * 1000;
  const CODE_TRIES = 30;
  const codeKey = (request: FastifyRequest) => `code:ip:${addressKey(request.ip)}`;
  const tooManyCodes = async (request: FastifyRequest) =>
    (await countAttempt(db, codeKey(request), CODE_WINDOW)) > CODE_TRIES;
  // Giving an attempt back is best done, never a reason to answer an error (an order may already be saved).
  const giveCodeBack = (request: FastifyRequest) =>
    giveBack(db, codeKey(request)).catch((error: unknown) =>
      request.log.warn({ err: error }, 'code try not given back'),
    );
  // What a guess learns: these refusals stay counted.
  const COUNTED = new Set([UNKNOWN_CODE, USED_BY_NUMBER]);

  app.post('/checkout/quote', { schema: { body: quoteRequestSchema } }, async (request): Promise<CheckoutQuote> => {
    const { visible } = await categories.get();
    const req = request.body as QuoteRequest;
    if (req.code && (await tooManyCodes(request))) {
      const { couponId: _, ...quote } = await quoteCart(db, visible, { ...req, code: null });
      return { ...quote, code: { code: req.code, kind: null, offer: '', discountPaisa: 0, problem: TOO_MANY_CODES } };
    }
    // The coupon's own id stays here.
    const { couponId: _, ...quote } = await quoteCart(db, visible, req);
    if (req.code && quote.code?.problem !== UNKNOWN_CODE) await giveCodeBack(request);
    return quote;
  });

  app.post('/orders', { schema: { body: orderRequestSchema } }, async (request, reply) => {
    const { visible } = await categories.get();
    const req = request.body as OrderRequest;
    // A checkout sent again gets its order back (placeOrder), whatever was tried from its address since.
    const counted = !!req.code && !(await db.order.count({ where: { checkoutId: req.checkoutId } }));
    if (counted && (await tooManyCodes(request))) throw new ApiProblem(429, 'TOO_MANY_ATTEMPTS', TOO_MANY_CODES);
    try {
      const { created, order } = await placeOrder(db, visible, req, {
        clientIp: addressKey(request.ip),
        secret,
        userId: (await customer?.(request, reply))?.id ?? null,
      });
      if (counted) await giveCodeBack(request);
      return reply.status(created ? 201 : 200).send(order);
    } catch (error) {
      if (counted && !(error instanceof ApiProblem && COUNTED.has(error.message))) await giveCodeBack(request);
      throw error;
    }
  });

  // Order numbers run in sequence, so with a customer's phone their orders could be found by trying numbers. Misses are
  // limited per client address (generously: mobile networks put many customers behind one) and per phone number,
  // counted in the database. Never per order number: anyone could then lock an order's owner out. A lookup is counted
  // before it runs and given back when it matches, so customers sharing an address don't use up each other's tries.
  const WINDOW = 15 * 60 * 1000;
  app.post('/orders/track', { schema: { body: trackRequestSchema } }, async (request) => {
    const { number, phone } = request.body as TrackRequest;
    const keys = [`track:ip:${addressKey(request.ip)}`, `track:phone:${phone}`];
    const [byAddress, byPhone] = await Promise.all(keys.map((k) => countAttempt(db, k, WINDOW)));
    if (byAddress! > 30 || byPhone! > 10) {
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
    await Promise.all(keys.map((k) => giveBack(db, k)));
    return order;
  });

  // How customers can pay: bank transfer is offered while the shop has an active account.
  app.get('/payment-methods', async () => ({ bankAccounts: await activeBankAccounts(db) }));

  app.register(async (scope) => {
    // Receipts (photos or PDFs) in this scope only; the other routes take JSON alone.
    scope.addContentTypeParser(
      [...RECEIPT_MEDIA_TYPES, 'application/octet-stream'],
      { parseAs: 'buffer' },
      (_r, body, done) => done(null, body),
    );
    scope.post(
      '/orders/:number/receipt',
      {
        schema: { params: orderParams, querystring: tokenQuery },
        bodyLimit: MAX_RECEIPT_BYTES,
        config: { tooLargeMessage: RECEIPT_TOO_LARGE },
      },
      async (request) => {
        const { number } = request.params as { number: number };
        const { token } = request.query as { token: string };
        const id = await orderByLink(db, number, token);
        if (!id) throw new ApiProblem(404, 'NOT_FOUND', 'Order not found');
        await takeReceipt(db, receipts, id, Buffer.isBuffer(request.body) ? request.body : null);
        return customerOrder(db, id);
      },
    );
  });

  app.get(
    '/orders/:number',
    {
      schema: { params: orderParams, querystring: tokenQuery },
    },
    async (request, reply) => {
      const { number } = request.params as { number: number };
      const { token } = request.query as { token: string };
      const id = await orderByLink(db, number, token);
      if (!id) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
      return customerOrder(db, id);
    },
  );
};
