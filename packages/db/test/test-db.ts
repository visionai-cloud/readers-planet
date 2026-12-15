import { existsSync } from 'node:fs';

const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/**
 * Connection used only to create and drop each run's own database. Its database name must end in
 * _test, and every run works in a new `<that name>_<run id>` database, so tests never touch other data.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://rp:rp@localhost:56432/readers_planet_test';

if (!new URL(TEST_DATABASE_URL).pathname.endsWith('_test')) {
  throw new Error(`TEST_DATABASE_URL must point at a *_test database, got ${new URL(TEST_DATABASE_URL).pathname}`);
}

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export { resetTables } from '../src/testing';
