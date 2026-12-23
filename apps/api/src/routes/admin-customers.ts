import type { PrismaClient } from '@rp/db';
import {
  adminCustomersQuerySchema,
  prepaySchema,
  type AdminCustomersQuery,
  type PrepayInput,
} from '@rp/shared/admin-customers';
import type { FastifyPluginAsync } from 'fastify';
import { exportCustomers, listCustomers, setPrepay } from '../orders/customers';

/**
 * Staff's customers list, and putting a number on prepay or lifting it, under /api/v1/admin (the staff guard runs
 * first: routes/admin.ts).
 */
export const adminCustomerRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/customers', { schema: { querystring: adminCustomersQuerySchema } }, async (request) =>
    listCustomers(db, request.query as AdminCustomersQuery),
  );

  app.get('/customers/export', { schema: { querystring: adminCustomersQuerySchema } }, async (request, reply) => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="customers-${day}.csv"`)
      .header('cache-control', 'no-store')
      .send(await exportCustomers(db, request.query as AdminCustomersQuery));
  });

  app.put('/customers/prepay', { schema: { body: prepaySchema } }, async (request) => {
    const { phone, prepayOnly } = request.body as PrepayInput;
    return setPrepay(db, phone, prepayOnly, request.staff!.id);
  });
};
