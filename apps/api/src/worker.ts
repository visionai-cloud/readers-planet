import { createPrismaClient } from '@rp/db';
import { pino } from 'pino';
import { loadWorkerConfig } from './config';
import { startJobs } from './jobs';
import { loadLocalEnv } from './local-env';

// The background worker: runs scheduled jobs (pg-boss). One process beside the API; more than one is safe, since each
// job runs once whichever process takes it.

loadLocalEnv();

const config = loadWorkerConfig(process.env);
const log = pino({ level: config.LOG_LEVEL, base: { service: 'worker' } });
const db = createPrismaClient(config.DATABASE_URL, { poolMax: config.DB_POOL_MAX });
const boss = await startJobs({ db, connectionString: config.DATABASE_URL, log });
log.info('worker started');

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    log.info({ signal }, 'shutting down');
    // Lets a running job finish (up to 30 seconds), then closes the connections.
    boss
      .stop({ graceful: true, timeout: 30_000 })
      .then(() => db.$disconnect())
      .then(
        () => process.exit(0),
        (error: unknown) => {
          log.error({ err: error }, 'shutdown failed');
          process.exit(1);
        },
      );
  });
}
