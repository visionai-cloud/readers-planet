import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';

// What the staff guard (admin.ts) and the customer guard (account.ts) share: the refusal's shape, the session with
// its renewed cookie passed on, and the same-site rule for changes.

/** A refusal in the API's error shape, never cached. */
export const deny = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).header('cache-control', 'no-store').send({ error: { code, message } });

/** The request's headers, for a Better Auth instance's getSession. */
export const sessionHeaders = (request: FastifyRequest) => ({
  headers: fromNodeHeaders(request.headers),
  returnHeaders: true as const,
});

/**
 * The session from getSession(sessionHeaders(request)), with a renewed session cookie (sessions are extended while
 * in use) passed on to the browser.
 */
export function renewed<S>(reply: FastifyReply, { headers, response }: { headers: Headers; response: S }): S {
  const cookies = headers.getSetCookie();
  if (cookies.length > 0) reply.header('set-cookie', cookies);
  return response;
}

const READS = new Set(['GET', 'HEAD']);

/**
 * Whether a request may go ahead on the site at `siteUrl`: reads always, changes only when sent from the site itself.
 * Session cookies are SameSite=Lax already; this doesn't rely on that alone.
 */
export const fromSite = (siteUrl: string) => {
  const site = new URL(siteUrl).origin;
  return (request: FastifyRequest) => READS.has(request.method) || request.headers.origin === site;
};
