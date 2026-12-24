import type { PrismaClient } from '@rp/db';
import {
  adminOrdersQuerySchema,
  cancelSchema,
  bulkShipSchema,
  callSchema,
  confirmSchema,
  manyOrdersQuerySchema,
  type CallInput,
  noteSchema,
  rejectPaymentSchema,
  returnSchema,
  verifyPaymentSchema,
  shipSchema,
  zoneInputSchema,
  type AdminOrdersQuery,
  type ZoneInput,
} from '@rp/shared/admin-orders';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { bankAccountInputSchema, type BankAccountInput } from '@rp/shared/payments';
import { adminAlerts } from '../alerts/alerts';
import { reportQuerySchema, type ReportQuery } from '@rp/shared/reports';
import { dashboard, waitingCounts } from '../orders/dashboard';
import { adminReport } from '../orders/reports';
import { ApiProblem } from '../errors';
import {
  bankAccounts,
  createBankAccount,
  deleteBankAccount,
  receiptLink,
  updateBankAccount,
} from '../payments/payments';
import { unavailableReceiptStore, type ReceiptStore } from '../storage';
import {
  addNote,
  cancelOrder,
  confirmOrder,
  createZone,
  deleteZone,
  deliverOrder,
  returnOrder,
  getOrder,
  bulkShip,
  exportOrders,
  listOrders,
  manyOrders,
  recordCall,
  listZones,
  markRefunded,
  orderCounts,
  rejectPayment,
  verifyPayment,
  shipOrder,
  updateZone,
} from '../orders/admin-orders';

const idParams = z.object({ id: z.uuid() });
type Id = { id: string };

/**
 * Staff's orders and delivery zones, under /api/v1/admin (the staff guard runs first: routes/admin.ts). Every step
 * answers with the order as it is now.
 */
export const adminOrderRoutes: FastifyPluginAsync<{ db: PrismaClient; receipts?: ReceiptStore }> = async (
  app,
  { db, receipts = unavailableReceiptStore },
) => {
  const staffId = (request: FastifyRequest) => request.staff!.id;
  const current = async (id: string) => (await getOrder(db, id))!;

  app.get('/orders', { schema: { querystring: adminOrdersQuerySchema } }, async (request) =>
    listOrders(db, request.query as AdminOrdersQuery),
  );

  app.get('/orders/counts', async () => orderCounts(db));

  app.get('/orders/many', { schema: { querystring: manyOrdersQuerySchema } }, async (request) => ({
    orders: await manyOrders(db, (request.query as z.infer<typeof manyOrdersQuerySchema>).ids),
  }));

  app.post('/orders/bulk-ship', { schema: { body: bulkShipSchema } }, async (request) => {
    const { ids, courier } = request.body as z.infer<typeof bulkShipSchema>;
    return bulkShip(db, ids, staffId(request), courier);
  });

  app.get('/orders/export', { schema: { querystring: adminOrdersQuerySchema } }, async (request, reply) => {
    const q = request.query as AdminOrdersQuery;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="orders-${q.view}-${day}.csv"`)
      .header('cache-control', 'no-store')
      .send(await exportOrders(db, q));
  });
  app.get('/dashboard', async () => dashboard(db));
  // Reports (design: admin/reports.html): a period's orders against the period before.
  app.get('/reports', { schema: { querystring: reportQuerySchema } }, async (request) =>
    adminReport(db, (request.query as ReportQuery).period),
  );
  // What waits for staff, for the sidebar: with the customers' alerts that are ready to send (alerts/alerts.ts).
  app.get('/counts', async () => {
    const { visible } = await app.categoryCache.get();
    const [counts, alerts] = await Promise.all([
      waitingCounts(db),
      adminAlerts(
        db,
        visible.map((c) => c.id),
      ),
    ]);
    return { ...counts, alertsDue: alerts.due };
  });

  app.get('/orders/:id', { schema: { params: idParams } }, async (request) => {
    const order = await getOrder(db, (request.params as Id).id);
    if (!order) throw new ApiProblem(404, 'NOT_FOUND', 'Order not found');
    return order;
  });

  app.post('/orders/:id/confirm', { schema: { params: idParams, body: confirmSchema } }, async (request) => {
    const { id } = request.params as Id;
    await confirmOrder(db, id, staffId(request), (request.body as z.infer<typeof confirmSchema>).note);
    return current(id);
  });

  app.post('/orders/:id/call', { schema: { params: idParams, body: callSchema } }, async (request) => {
    const { id } = request.params as Id;
    await recordCall(db, id, staffId(request), request.body as CallInput);
    return current(id);
  });

  app.post('/orders/:id/cancel', { schema: { params: idParams, body: cancelSchema } }, async (request) => {
    const { id } = request.params as Id;
    await cancelOrder(db, id, staffId(request), (request.body as z.infer<typeof cancelSchema>).reason);
    return current(id);
  });

  app.post('/orders/:id/ship', { schema: { params: idParams, body: shipSchema } }, async (request) => {
    const { id } = request.params as Id;
    await shipOrder(db, id, staffId(request), request.body as z.infer<typeof shipSchema>);
    return current(id);
  });

  app.post('/orders/:id/deliver', { schema: { params: idParams } }, async (request) => {
    const { id } = request.params as Id;
    await deliverOrder(db, id, staffId(request));
    return current(id);
  });

  app.post('/orders/:id/return', { schema: { params: idParams, body: returnSchema } }, async (request) => {
    const { id } = request.params as Id;
    await returnOrder(db, id, staffId(request), (request.body as z.infer<typeof returnSchema>).reason);
    return current(id);
  });

  app.post('/orders/:id/notes', { schema: { params: idParams, body: noteSchema } }, async (request) => {
    const { id } = request.params as Id;
    await addNote(db, id, staffId(request), (request.body as z.infer<typeof noteSchema>).message);
    return current(id);
  });

  app.post(
    '/orders/:id/verify-payment',
    { schema: { params: idParams, body: verifyPaymentSchema } },
    async (request) => {
      const { id } = request.params as Id;
      await verifyPayment(db, id, staffId(request), (request.body as z.infer<typeof verifyPaymentSchema>).paymentId);
      return current(id);
    },
  );

  app.post('/orders/:id/mark-refunded', { schema: { params: idParams } }, async (request) => {
    const { id } = request.params as Id;
    await markRefunded(db, id, staffId(request));
    return current(id);
  });

  app.post(
    '/orders/:id/reject-payment',
    { schema: { params: idParams, body: rejectPaymentSchema } },
    async (request) => {
      const { id } = request.params as Id;
      const { paymentId, reason } = request.body as z.infer<typeof rejectPaymentSchema>;
      await rejectPayment(db, id, staffId(request), paymentId, reason);
      return current(id);
    },
  );

  // A receipt opens through a 5-minute link to the private bucket (staff open it from the order page).
  app.get('/payments/:id/receipt', { schema: { params: idParams } }, async (request, reply) =>
    reply.redirect(await receiptLink(db, receipts, (request.params as Id).id), 302),
  );

  app.get('/bank-accounts', async () => ({ accounts: await bankAccounts(db) }));

  app.post('/bank-accounts', { schema: { body: bankAccountInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createBankAccount(db, request.body as BankAccountInput)),
  );

  app.patch('/bank-accounts/:id', { schema: { params: idParams, body: bankAccountInputSchema } }, async (request) =>
    updateBankAccount(db, (request.params as Id).id, request.body as BankAccountInput),
  );

  app.delete('/bank-accounts/:id', { schema: { params: idParams } }, async (request) => {
    await deleteBankAccount(db, (request.params as Id).id);
    return { deleted: true };
  });

  app.get('/shipping-zones', async () => ({ zones: await listZones(db) }));

  app.post('/shipping-zones', { schema: { body: zoneInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createZone(db, request.body as ZoneInput)),
  );

  app.patch('/shipping-zones/:id', { schema: { params: idParams, body: zoneInputSchema } }, async (request) =>
    updateZone(db, (request.params as Id).id, request.body as ZoneInput),
  );

  app.delete('/shipping-zones/:id', { schema: { params: idParams } }, async (request) => {
    await deleteZone(db, (request.params as Id).id);
    return { deleted: true };
  });
};
