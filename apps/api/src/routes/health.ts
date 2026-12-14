import type { PrismaClient } from '@rp/db';
import type { FastifyPluginAsync } from 'fastify';

const DB_TIMEOUT_MS = 2_000;

/** GET /api/health: public. Used by Docker, uptime monitoring and the post-deploy smoke test. */
export const healthRoutes: FastifyPluginAsync<{ db: PrismaClient; version: string }> = async (app, { db, version }) => {
  app.get('/health', async (_request, reply) => {
    const database = await Promise.race([
      db.$queryRaw`SELECT 1`.then(() => 'ok' as const),
      new Promise<'unreachable'>((resolve) => setTimeout(() => resolve('unreachable'), DB_TIMEOUT_MS).unref()),
    ]).catch(() => 'unreachable' as const);
    const ok = database === 'ok';
    return reply
      .header('cache-control', 'no-store')
      .status(ok ? 200 : 503)
      .send({ status: ok ? 'ok' : 'error', version, checks: { database } });
  });
};
