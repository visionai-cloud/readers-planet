import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

/** Every error response has this shape: { error: { code, message, issues? } }. */
export function errorHandler(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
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
  const status = error.statusCode ?? 500;
  if (status >= 500) {
    request.log.error({ err: error }, 'request failed');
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
