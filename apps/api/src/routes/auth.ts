import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginAsync } from 'fastify';
import { CLIENT_IP_HEADER } from '../auth';

/**
 * A Better Auth instance's endpoints (staff under /api/auth, customers under /api/account/auth): the Fastify request
 * becomes a Fetch Request, and the answer is copied back. Errors keep Better Auth's own shape (`{ code, message }`).
 */
export const authRoutes: FastifyPluginAsync<{
  auth: { handler: (request: Request) => Promise<Response> };
  siteUrl: string;
  /** The endpoints' path under the plugin's prefix, ending in `/*`. */
  path: string;
}> = async (app, { auth, siteUrl, path }) => {
  // Better Auth reads the body itself: pass it on exactly as sent (any type, or empty), instead of Fastify's JSON parse.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'string' }, (_request, body, done) => done(null, body));

  app.route({
    method: ['GET', 'POST'],
    url: path,
    async handler(request, reply) {
      const headers = fromNodeHeaders(request.headers);
      // The client's address as Fastify sees it (trusting only the configured proxies): rate limits key on it, and a
      // client can't choose its own by sending this header.
      headers.set(CLIENT_IP_HEADER, request.ip);

      const response = await auth.handler(
        new Request(new URL(request.url, siteUrl), {
          method: request.method,
          headers,
          ...(typeof request.body === 'string' && request.body !== '' ? { body: request.body } : {}),
        }),
      );

      reply.status(response.status);
      response.headers.forEach((value, key) => {
        if (key !== 'set-cookie') reply.header(key, value);
      });
      // Every cookie separately: a sign-in can set the session and the two-factor cookie together.
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) reply.header('set-cookie', cookies);
      reply.header('cache-control', 'no-store');
      return reply.send(response.body ? await response.text() : null);
    },
  });
};
