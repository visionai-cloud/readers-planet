import type { PrismaClient } from '@rp/db';
import {
  adminOrdersQuerySchema,
  cancelSchema,
  confirmSchema,
  noteSchema,
  shipSchema,
  zoneInputSchema,
  type AdminOrdersQuery,
  type ZoneInput,
} from '@rp/shared/admin-orders';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  addNote,
  cancelOrder,
  confirmOrder,
  createZone,
  deleteZone,
  deliverOrder,
  getOrder,
  listOrders,
  listZones,
  orderCounts,
  shipOrder,
  updateZone,
} from '../orders/admin-orders';

const idParams = z.object({ id: z.uuid() });
type Id = { id: string };

/**
 * Staff's orders and delivery zones, under /api/v1/admin (the staff guard runs first: routes/admin.ts). Every step
 * answers with the order as it is now.
 */
export const adminOrderRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  const staffId = (request: FastifyRequest) => request.staff!.id;
  const current = async (id: string) => (await getOrder(db, id))!;

  app.get('/orders', { schema: { querystring: adminOrdersQuerySchema } }, async (request) =>
    listOrders(db, request.query as AdminOrdersQuery),
  );

  app.get('/orders/counts', async () => orderCounts(db));

  app.get('/orders/:id', { schema: { params: idParams } }, async (request, reply) => {
    const order = await getOrder(db, (request.params as Id).id);
    if (!order) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    return order;
  });

  app.post('/orders/:id/confirm', { schema: { params: idParams, body: confirmSchema } }, async (request) => {
    const { id } = request.params as Id;
    await confirmOrder(db, id, staffId(request), (request.body as z.infer<typeof confirmSchema>).note);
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

  app.post('/orders/:id/notes', { schema: { params: idParams, body: noteSchema } }, async (request) => {
    const { id } = request.params as Id;
    await addNote(db, id, staffId(request), (request.body as z.infer<typeof noteSchema>).message);
    return current(id);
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
