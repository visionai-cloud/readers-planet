import type { PrismaClient } from '@rp/db';
import { printJobSchema, type PrintJobRequest } from '@rp/shared/print';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { addressKey } from '../client-address';
import { ApiProblem } from '../errors';
import {
  createPrintJob,
  customerPrintJob,
  MAX_COVER_BYTES,
  MAX_INTERIOR_BYTES,
  printJobByLink,
  printOffer,
  takePrintFile,
} from '../print/print';
import { unavailablePrintFileStore, type PrintFileStore } from '../storage';

const jobParams = z.object({ number: z.coerce.number().int().min(1).max(2_147_483_646) });
const fileParams = jobParams.extend({ kind: z.enum(['interior', 'cover']) });
const tokenQuery = z.object({ token: z.string().min(16).max(64) });
type JobParams = z.infer<typeof fileParams>;

/**
 * Print on demand under /api/v1: the offer (rates while open), a customer's job, its files, and its page. A job's
 * routes need its link's secret; nothing here is cached. A job sent signed in also shows in the customer's account.
 */
export const printRoutes: FastifyPluginAsync<{
  db: PrismaClient;
  secret: string;
  files?: PrintFileStore;
  /** The signed-in customer, if any (routes/account.ts). */
  customer?: (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string } | null>;
}> = async (app, { db, secret, files = unavailablePrintFileStore, customer }) => {
  const byLink = async (params: unknown, query: unknown) => {
    const { number } = params as JobParams;
    const id = await printJobByLink(db, number, (query as { token: string }).token);
    if (!id) throw new ApiProblem(404, 'NOT_FOUND', 'Print job not found');
    return id;
  };

  app.get('/print', async (_request, reply) =>
    reply.header('cache-control', 'public, max-age=60').send(await printOffer(db)),
  );

  app.post('/print/jobs', { schema: { body: printJobSchema } }, async (request, reply) => {
    const job = await createPrintJob(
      db,
      request.body as PrintJobRequest,
      secret,
      addressKey(request.ip),
      (await customer?.(request, reply))?.id ?? null,
    );
    return reply.status(201).header('cache-control', 'no-store').send(job);
  });

  app.get('/print/jobs/:number', { schema: { params: jobParams, querystring: tokenQuery } }, async (request, reply) =>
    reply
      .header('cache-control', 'no-store')
      .send(await customerPrintJob(db, await byLink(request.params, request.query))),
  );

  // Files come as their own bytes (a PDF or an image), one request each.
  await app.register(async (scope) => {
    scope.addContentTypeParser(
      ['application/pdf', 'image/jpeg', 'image/png', 'application/octet-stream'],
      { parseAs: 'buffer' },
      (_r, body, done) => done(null, body),
    );
    scope.post(
      '/print/jobs/:number/files/:kind',
      {
        schema: { params: fileParams, querystring: tokenQuery },
        bodyLimit: MAX_INTERIOR_BYTES,
        config: { tooLargeMessage: 'Files can be up to 50 MB. Send a larger one on WhatsApp.' },
      },
      async (request, reply) => {
        const { kind } = request.params as JobParams;
        const id = await byLink(request.params, request.query);
        const body = Buffer.isBuffer(request.body) ? request.body : null;
        if (kind === 'cover' && body && body.length > MAX_COVER_BYTES) {
          throw new ApiProblem(413, 'TOO_LARGE', 'A cover can be up to 20 MB.');
        }
        return reply.header('cache-control', 'no-store').send(await takePrintFile(db, files, id, kind, body));
      },
    );
  });
};
