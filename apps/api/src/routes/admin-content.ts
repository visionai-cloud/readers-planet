import type { PrismaClient } from '@rp/db';
import { helpPageInputSchema, storeSettingsSchema, type HelpPageInput, type StoreSettings } from '@rp/shared/content';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  bookRequests,
  helpPagesForStaff,
  REQUEST_STATUSES,
  saveHelpPage,
  saveStoreSettings,
  storeSettings,
  updateBookRequest,
  type RequestStatus,
} from '../content/content';

/** Staff's store content, under /api/v1/admin (the admin guard runs first): settings, help pages, book requests. */
export const adminContentRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/settings', async () => storeSettings(db));
  app.put('/settings', { schema: { body: storeSettingsSchema } }, async (request) =>
    saveStoreSettings(db, request.body as StoreSettings),
  );

  app.get('/pages', async () => ({ pages: await helpPagesForStaff(db) }));
  app.put(
    '/pages/:slug',
    { schema: { params: z.object({ slug: z.string().max(60) }), body: helpPageInputSchema } },
    async (request) => saveHelpPage(db, (request.params as { slug: string }).slug, request.body as HelpPageInput),
  );

  app.get(
    '/book-requests',
    { schema: { querystring: z.object({ status: z.enum(REQUEST_STATUSES).optional() }) } },
    async (request) => bookRequests(db, (request.query as { status?: RequestStatus }).status),
  );
  app.patch(
    '/book-requests/:id',
    {
      schema: {
        params: z.object({ id: z.uuid() }),
        body: z.object({
          status: z.enum(REQUEST_STATUSES),
          staffNote: z
            .string()
            .trim()
            .max(1000)
            .nullable()
            .transform((v) => v || null),
        }),
      },
    },
    async (request) =>
      updateBookRequest(
        db,
        (request.params as { id: string }).id,
        request.body as { status: RequestStatus; staffNote: string | null },
      ),
  );
};
