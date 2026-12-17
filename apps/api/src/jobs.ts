import type { PrismaClient } from '@rp/db';
import { PgBoss } from 'pg-boss';
import { expireUnpaidOrders } from './orders/expiry';

// Background jobs (pg-boss, on the same Postgres). pg-boss keeps its tables in their own `pgboss` schema and creates
// and migrates them itself on start; Prisma owns `public` only. The Data API doesn't expose `pgboss`.

export const EXPIRE_UNPAID_ORDERS = 'expire-unpaid-orders';

export interface JobsLog {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
}

export interface JobsOptions {
  db: PrismaClient;
  connectionString: string;
  log: JobsLog;
  /** Connections pg-boss may hold, besides Prisma's. */
  poolMax?: number;
  /** Set false in tests, which send jobs themselves. */
  schedule?: boolean;
  /** Sends a failed job's error on (Sentry, when configured). */
  reportError?: (error: unknown, job: string) => void;
}

/** Starts the job queue and its workers. Stop it with `boss.stop()` before the database client disconnects. */
export async function startJobs({ db, connectionString, log, poolMax = 2, schedule = true, reportError }: JobsOptions) {
  const boss = new PgBoss({ connectionString, schema: 'pgboss', max: poolMax, application_name: 'rp-worker' });
  boss.on('error', (error) => {
    log.error({ err: error }, 'job queue error');
    reportError?.(error, 'queue');
  });
  boss.on('warning', (warning) => log.warn({ warning }, 'job queue warning'));
  await boss.start();

  // One run at a time; a run that fails is retried, and the next one comes five minutes later anyway.
  await boss.createQueue(EXPIRE_UNPAID_ORDERS, { policy: 'singleton', retryLimit: 2, expireInSeconds: 600 });
  if (schedule) await boss.schedule(EXPIRE_UNPAID_ORDERS, '*/5 * * * *');
  await boss.work(EXPIRE_UNPAID_ORDERS, async () => {
    try {
      const numbers = await expireUnpaidOrders(db);
      if (numbers.length) log.info({ orders: numbers }, 'cancelled bank-transfer orders not paid in time');
    } catch (error) {
      // pg-boss records the failure in its tables and retries; say so where people look.
      log.error({ err: error, job: EXPIRE_UNPAID_ORDERS }, 'job failed');
      reportError?.(error, EXPIRE_UNPAID_ORDERS);
      throw error;
    }
  });
  return boss;
}
