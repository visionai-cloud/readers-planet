import { Prisma } from '@rp/db';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

/**
 * An error a route raises on purpose, with its status: a conflict (409), an unknown record (404), or a field the schema
 * can't check alone, such as an id that must exist (400). `issues` name the fields, as validation errors do.
 */
export class ApiProblem extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = 'ApiProblem';
  }
}

/**
 * Passes a server error on to error tracking. `route` is the route's pattern (`/api/v1/orders/:number`), never the
 * address itself: order links carry a secret in the query string.
 */
export type ReportError = (error: Error, context: { method: string; route: string }) => void;

/** Every error response has this shape: { error: { code, message, issues? } }. Server errors are also reported. */
export function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
  reportError?: ReportError,
) {
  if (error instanceof ApiProblem) {
    return reply
      .status(error.statusCode)
      .send({ error: { code: error.code, message: error.message, ...(error.issues ? { issues: error.issues } : {}) } });
  }
  if (error.validation !== undefined || error.cause instanceof ZodError) {
    const zod = error.cause instanceof ZodError ? error.cause : undefined;
    const issues = zod?.issues.map((i) => ({
      path: [error.validationContext ?? 'body', ...i.path].join('.'),
      message: i.message,
    }));
    return reply
      .status(400)
      .send({ error: { code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', issues } });
  }
  // The database's own rules, when a save got past a route's checks (two saves racing for one value, say).
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return reply.status(409).send({
        error: { code: 'CONFLICT', message: 'Someone saved the same value just now. Check and try again.' },
      });
    }
    // Removed between a route's check and its write.
    if (error.code === 'P2025') {
      return reply
        .status(404)
        .send({ error: { code: 'NOT_FOUND', message: 'This record no longer exists. Reload the page.' } });
    }
    // Too long for its column, a reference that doesn't exist, a check constraint.
    if (['P2000', 'P2003', 'P2004'].includes(error.code)) {
      return reply
        .status(400)
        .send({ error: { code: 'VALIDATION_FAILED', message: 'The database refused this change. Check the values.' } });
    }
  }
  if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
    const message = request.routeOptions.config.tooLargeMessage ?? 'This is more than the server takes at once.';
    return reply.status(413).send({ error: { code: 'TOO_LARGE', message } });
  }
  const status = error.statusCode ?? 500;
  if (status >= 500) {
    request.log.error({ err: error }, 'request failed');
    reportError?.(error, { method: request.method, route: request.routeOptions.url ?? 'unknown' });
    return reply.status(500).send({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
  }
  // Fastify's own 4xx errors (malformed JSON, body too large, unsupported media type) are safe to describe.
  return reply
    .status(status)
    .send({ error: { code: status === 400 ? 'BAD_REQUEST' : (error.code ?? 'ERROR'), message: error.message } });
}

export function notFoundHandler(request: FastifyRequest, reply: FastifyReply) {
  return reply
    .status(404)
    .send({ error: { code: 'NOT_FOUND', message: `Route ${request.method} ${request.url} not found` } });
}

declare module 'fastify' {
  interface FastifyContextConfig {
    /** What a 413 says on this route (the size limit in words people can act on). */
    tooLargeMessage?: string;
  }
}
