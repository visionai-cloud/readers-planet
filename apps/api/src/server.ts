import { createPrismaClient } from '@rp/db';
import { buildApp } from './app';
import { authSettings, coverStore, loadConfig, mailer, printFileStore, receiptStore } from './config';
import { loadLocalEnv } from './local-env';
import { startSentry, stopSentry } from './sentry';

loadLocalEnv();

const config = loadConfig(process.env);
const version = process.env.APP_VERSION ?? 'dev';
const capture = startSentry({
  dsn: config.SENTRY_DSN,
  environment: config.SENTRY_ENVIRONMENT,
  release: version,
  service: 'api',
});
const db = createPrismaClient(config.DATABASE_URL, { poolMax: config.DB_POOL_MAX });
const covers = coverStore(config);
const app = buildApp({
  db,
  logLevel: config.LOG_LEVEL,
  version,
  auth: authSettings(config),
  trustProxy: config.TRUST_PROXY,
  covers,
  receipts: receiptStore(config),
  printFiles: printFileStore(config),
  mailer: mailer(config),
  reportError: capture && ((error, { method, route }) => capture(error, { route: `${method} ${route}` })),
});
if (!covers) app.log.warn('Supabase Storage is not configured: cover uploads will answer 503');
if (!capture) app.log.warn('SENTRY_DSN is not set: errors are only logged');
app.addHook('onClose', async () => {
  await db.$disconnect();
  await stopSentry();
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, 'shutting down');
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}

await app.listen({ host: config.HOST, port: config.PORT });
