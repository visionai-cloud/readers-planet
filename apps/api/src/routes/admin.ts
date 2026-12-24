import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { PrismaClient } from '@rp/db';
import type { Auth } from '../auth';
import type { CoverStore } from '../catalog/covers';
import type { PrintFileStore, ReceiptStore } from '../storage';
import { adminCatalogRoutes } from './admin-catalog';
import { adminContentRoutes } from './admin-content';
import { adminCouponRoutes } from './admin-coupons';
import { adminCustomerRoutes } from './admin-customers';
import { adminOrderRoutes } from './admin-orders';
import { adminAlertRoutes } from './admin-alerts';
import { adminPrintRoutes } from './admin-print';
import { adminReviewRoutes } from './admin-reviews';
import { adminSocialRoutes } from './admin-social';
import { deny, fromSite, renewed, sessionHeaders } from './guard';

export interface Staff {
  id: string;
  email: string;
  name: string;
}

/**
 * The gate in front of every admin route, in this order (docs/API.md):
 * - a session: 401 UNAUTHENTICATED
 * - a staff account: 403 FORBIDDEN
 * - the authenticator app set up: 403 TWO_FACTOR_REQUIRED (the admin then shows the set-up step)
 * - this session made by entering a code: 403 SIGN_IN_AGAIN (a password-only session from before the app was set up,
 *   or a "trusted device" one, never reaches the admin)
 * - for changes (not GET or HEAD), a request from our own site: 403 CROSS_SITE. The session cookie is SameSite=Lax
 *   already; this doesn't rely on that alone.
 * A renewed session cookie (Better Auth extends a session in use every hour) is passed on to the browser.
 */
export function staffGuard(auth: Auth, siteUrl: string) {
  const allowed = fromSite(siteUrl);
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const session = renewed(reply, await auth.api.getSession(sessionHeaders(request)));
    if (!session) return deny(reply, 401, 'UNAUTHENTICATED', 'Sign in to continue.');
    const { user } = session;
    if (user.role !== 'ADMIN') return deny(reply, 403, 'FORBIDDEN', 'This area is for staff.');
    if (!user.twoFactorEnabled) {
      return deny(reply, 403, 'TWO_FACTOR_REQUIRED', 'Set up your authenticator app to continue.');
    }
    if (!session.session.twoFactorVerified) {
      return deny(reply, 403, 'SIGN_IN_AGAIN', 'Sign in again with your authenticator app code.');
    }
    if (!allowed(request)) {
      return deny(reply, 403, 'CROSS_SITE', 'Changes must come from the admin itself.');
    }
    request.staff = { id: user.id, email: user.email, name: user.name };
    reply.header('cache-control', 'no-store');
  };
}

/** Admin API under /api/v1/admin. Every route in it, and in the plugins it registers, passes the staff guard. */
export const adminRoutes: FastifyPluginAsync<{
  db: PrismaClient;
  covers?: CoverStore;
  receipts?: ReceiptStore;
  printFiles?: PrintFileStore;
}> = async (app, { db, covers, receipts, printFiles }) => {
  app.addHook('onRequest', app.requireStaff);
  app.register(adminCatalogRoutes, { prefix: '/catalog', db, covers });
  app.register(adminOrderRoutes, { db, receipts });
  app.register(adminContentRoutes, { db });
  app.register(adminCustomerRoutes, { db });
  app.register(adminReviewRoutes, { db });
  app.register(adminAlertRoutes, { db });
  app.register(adminCouponRoutes, { db });
  app.register(adminPrintRoutes, { db, files: printFiles });
  app.register(adminSocialRoutes, { prefix: '/social', db, covers });

  /** Who is signed in: the admin shell's header, and the sign-in page's check. */
  app.get('/me', async (request) => request.staff);
};

declare module 'fastify' {
  interface FastifyInstance {
    requireStaff: ReturnType<typeof staffGuard>;
  }
  interface FastifyRequest {
    staff?: Staff;
  }
}
