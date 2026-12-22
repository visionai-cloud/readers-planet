import type { PrismaClient } from '@rp/db';
import { PRINT_STATUSES, printJobUpdateSchema, printRatesSchema, type PrintStatus } from '@rp/shared/print';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  printBoard,
  printJobForStaff,
  printJobsForStaff,
  printSettingsForStaff,
  savePrintSettings,
  updatePrintJob,
} from '../print/print';
import { unavailablePrintFileStore, type PrintFileStore } from '../storage';

const idParams = z.object({ id: z.uuid() });
const settingsBody = z.object({ isOpen: z.boolean(), rates: printRatesSchema.nullable() });

/** Print on demand for staff, under /api/v1/admin/print: its rates and whether it is open, and the jobs. */
export const adminPrintRoutes: FastifyPluginAsync<{ db: PrismaClient; files?: PrintFileStore }> = async (
  app,
  { db, files = unavailablePrintFileStore },
) => {
  app.get('/print/settings', async () => printSettingsForStaff(db));
  app.put('/print/settings', { schema: { body: settingsBody } }, async (request) =>
    savePrintSettings(db, request.body as z.infer<typeof settingsBody>),
  );
  app.get(
    '/print/jobs',
    { schema: { querystring: z.object({ status: z.enum(PRINT_STATUSES).optional() }) } },
    async (request) => printJobsForStaff(db, (request.query as { status?: PrintStatus }).status),
  );
  app.get('/print/board', async () => printBoard(db));
  app.get('/print/jobs/:id', { schema: { params: idParams } }, async (request) =>
    printJobForStaff(db, files, (request.params as { id: string }).id),
  );
  app.patch('/print/jobs/:id', { schema: { params: idParams, body: printJobUpdateSchema } }, async (request) => {
    const body = request.body as z.output<typeof printJobUpdateSchema>;
    return updatePrintJob(db, files, (request.params as { id: string }).id, body);
  });
};
