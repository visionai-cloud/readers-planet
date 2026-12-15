import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { Auth } from '../auth';

export interface Staff {
  id: string;
  email: string;
  name: string;
}

const deny = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).header('cache-control', 'no-store').send({ error: { code, message } });

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * The gate in front of every admin route: a session (401), a staff account (403 FORBIDDEN), an authenticator app set
 * up (403 TWO_FACTOR_REQUIRED: the sign-in page then shows the set-up step), and, for changes, a request from our own
 * site (403 CROSS_SITE). The session cookie is SameSite=Lax already; the Origin check doesn't rely on that alone.
 */
export function staffGuard(auth: Auth, siteUrl: string) {
  const site = new URL(siteUrl).origin;
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!SAFE_METHODS.has(request.method) && request.headers.origin !== site) {
      return deny(reply, 403, 'CROSS_SITE', 'Changes must come from the admin itself.');
    }
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) return deny(reply, 401, 'UNAUTHENTICATED', 'Sign in to continue.');
    const { user } = session;
    if (user.role !== 'ADMIN') return deny(reply, 403, 'FORBIDDEN', 'This area is for staff.');
    if (!user.twoFactorEnabled) {
      return deny(reply, 403, 'TWO_FACTOR_REQUIRED', 'Set up your authenticator app to continue.');
    }
    request.staff = { id: user.id, email: user.email, name: user.name };
    reply.header('cache-control', 'no-store');
  };
}

/** Admin API under /api/v1/admin. Every route in it passes the staff guard. */
export const adminRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', app.requireStaff);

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
