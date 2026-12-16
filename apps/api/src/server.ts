import { createPrismaClient } from '@rp/db';
import { buildApp } from './app';
import { authSettings, coverStore, loadConfig, receiptStore } from './config';
import { loadLocalEnv } from './local-env';

loadLocalEnv();

const config = loadConfig(process.env);
const db = createPrismaClient(config.DATABASE_URL, { poolMax: config.DB_POOL_MAX });
const covers = coverStore(config);
const app = buildApp({
  db,
  logLevel: config.LOG_LEVEL,
  version: process.env.APP_VERSION ?? 'dev',
  auth: authSettings(config),
  trustProxy: config.TRUST_PROXY,
  covers,
  receipts: receiptStore(config),
});
if (!covers) app.log.warn('Supabase Storage is not configured: cover uploads will answer 503');
app.addHook('onClose', () => db.$disconnect());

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
