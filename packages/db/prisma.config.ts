import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not read .env itself. Load the repo-root .env when there is one (local development);
// CI and servers set the variables directly.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // The CLI (migrate) needs a direct connection; the app uses the pooled DATABASE_URL at runtime.
    // Empty fallback so `prisma generate` works without a database.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
});
