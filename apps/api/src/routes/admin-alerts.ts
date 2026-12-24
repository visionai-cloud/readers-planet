import type { PrismaClient } from '@rp/db';
import { alertsNotifiedSchema } from '@rp/shared/alerts';
import type { FastifyPluginAsync } from 'fastify';
import { adminAlerts, markNotified } from '../alerts/alerts';

/**
 * Customers' alerts, for staff (the admin guard runs first: routes/admin.ts): what to send now (books back in stock or
 * cheaper, new books by an author followed), each customer with how to reach them; and marking them told.
 */
export const adminAlertRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/alerts', async () => {
    const { visible } = await app.categoryCache.get();
    return adminAlerts(
      db,
      visible.map((c) => c.id),
    );
  });
  app.post('/alerts/notified', { schema: { body: alertsNotifiedSchema } }, async (request) =>
    markNotified(db, (request.body as { ids: string[] }).ids),
  );
};
