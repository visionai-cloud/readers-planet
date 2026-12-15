import { existsSync } from 'node:fs';
import { createPrismaClient } from '@rp/db';
import { buildApp } from './app';
import { loadConfig } from './config';

// Local development reads the repo-root .env; containers get real environment variables.
const rootEnv = new URL('../../../.env', import.meta.url);
if (process.env.NODE_ENV !== 'production' && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const config = loadConfig(process.env);
const db = createPrismaClient(config.DATABASE_URL, { poolMax: config.DB_POOL_MAX });
const app = buildApp({
  db,
  logLevel: config.LOG_LEVEL,
  version: process.env.APP_VERSION ?? 'dev',
  auth: {
    secret: config.BETTER_AUTH_SECRET,
    siteUrl: config.SITE_URL,
    secureCookies: config.NODE_ENV === 'production',
  },
  trustProxy: config.TRUST_PROXY,
});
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
