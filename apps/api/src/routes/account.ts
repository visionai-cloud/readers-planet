import type { PrismaClient } from '@rp/db';
import { addressInputSchema, profilePatchSchema, type AddressInput, type ProfilePatch } from '@rp/shared/account';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  accountOrders,
  accountProfile,
  addToWishlist,
  createAddress,
  deleteAddress,
  listAddresses,
  removeFromWishlist,
  updateAddress,
  updateProfile,
  wishlist,
  wishlistSlugs,
} from '../account/account';
import type { CategoryCache } from '../catalog/categories';
import type { CustomerAuth } from '../customer-auth';

const READS = new Set(['GET', 'HEAD']);
const deny = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).header('cache-control', 'no-store').send({ error: { code, message } });

/**
 * The signed-in customer, or null: from the customer sign-in cookie (customer-auth.ts). A renewed session cookie is
 * passed on. Staff sessions don't count here, even if one were sent under the customer cookie's name.
 */
export function customerSession(auth: CustomerAuth) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const { headers, response: session } = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    const renewed = headers.getSetCookie();
    if (renewed.length > 0) reply.header('set-cookie', renewed);
    if (!session || session.user.role !== 'CUSTOMER') return null;
    return { id: session.user.id };
  };
}

/** Every account route: a signed-in customer, and changes only from the store itself (not another site's form). */
export function customerGuard(auth: CustomerAuth, siteUrl: string) {
  const site = new URL(siteUrl).origin;
  const whoIs = customerSession(auth);
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const customer = await whoIs(request, reply);
    if (!customer) return deny(reply, 401, 'UNAUTHENTICATED', 'Sign in to continue.');
    if (!READS.has(request.method) && request.headers.origin !== site) {
      return deny(reply, 403, 'CROSS_SITE', 'Changes must come from the store itself.');
    }
    request.customer = customer;
    reply.header('cache-control', 'no-store');
  };
}

const idParams = z.object({ id: z.uuid() });
const slugParams = z.object({ slug: z.string().min(1).max(120) });

/** The customer's own account under /api/v1/account. Every route passes the customer guard. */
export const accountRoutes: FastifyPluginAsync<{
  db: PrismaClient;
  categories: CategoryCache;
  secret: string;
}> = async (app, { db, categories, secret }) => {
  app.addHook('onRequest', app.requireCustomer);
  const me = (request: FastifyRequest) => request.customer!.id;
  const visibleIds = async () => (await categories.get()).visible.map((c) => c.id);

  app.get('/', async (request) => accountProfile(db, me(request)));
  app.patch('/', { schema: { body: profilePatchSchema } }, async (request) =>
    updateProfile(db, me(request), request.body as ProfilePatch),
  );

  app.get('/orders', async (request) => ({ orders: await accountOrders(db, me(request), secret) }));

  app.get('/addresses', async (request) => ({ addresses: await listAddresses(db, me(request)) }));
  app.post('/addresses', { schema: { body: addressInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createAddress(db, me(request), request.body as AddressInput)),
  );
  app.put('/addresses/:id', { schema: { params: idParams, body: addressInputSchema } }, async (request) =>
    updateAddress(db, me(request), (request.params as { id: string }).id, request.body as AddressInput),
  );
  app.delete('/addresses/:id', { schema: { params: idParams } }, async (request, reply) => {
    await deleteAddress(db, me(request), (request.params as { id: string }).id);
    return reply.status(204).send();
  });

  app.get('/wishlist', async (request) => ({ items: await wishlist(db, me(request), await visibleIds()) }));
  app.get('/wishlist/slugs', async (request) => ({ slugs: await wishlistSlugs(db, me(request)) }));
  app.put('/wishlist/:slug', { schema: { params: slugParams } }, async (request, reply) => {
    await addToWishlist(db, me(request), (request.params as { slug: string }).slug, await visibleIds());
    return reply.status(204).send();
  });
  app.delete('/wishlist/:slug', { schema: { params: slugParams } }, async (request, reply) => {
    await removeFromWishlist(db, me(request), (request.params as { slug: string }).slug);
    return reply.status(204).send();
  });
};

/**
 * GET /api/v1/session: who is signed in (null for nobody, or staff) and their wishlist, for the store's header and
 * hearts. Always 200, so a guest's browser doesn't log an error on every page.
 */
export const sessionRoutes: FastifyPluginAsync<{
  db: PrismaClient;
  whoIs: ReturnType<typeof customerSession>;
}> = async (app, { db, whoIs }) => {
  app.get('/session', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const customer = await whoIs(request, reply);
    if (!customer) return { customer: null, wishlist: [] };
    const [profile, slugs] = await Promise.all([accountProfile(db, customer.id), wishlistSlugs(db, customer.id)]);
    return { customer: profile, wishlist: slugs };
  });
};

declare module 'fastify' {
  interface FastifyInstance {
    requireCustomer: ReturnType<typeof customerGuard>;
  }
  interface FastifyRequest {
    customer?: { id: string };
  }
}
