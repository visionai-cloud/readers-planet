import { existsSync } from 'node:fs';

const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/** A reachable Postgres for health checks. The API tests only read from it (SELECT 1). */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://rp:rp@localhost:56432/readers_planet_test';
