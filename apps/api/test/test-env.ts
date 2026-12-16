import { existsSync } from 'node:fs';
import { authSettings, loadConfig } from '../src/config';

const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/**
 * Admin connection used to CREATE and DROP each run's own database (test/global-setup.ts). Its database name must
 * end in _test; never point it at shared data.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://rp:rp@localhost:56432/readers_planet_test';

/** Sign-in settings for tests: the local secret, http://localhost:3000, cookies not Secure. */
export const TEST_AUTH = authSettings(loadConfig({ DATABASE_URL: 'postgresql://unused@localhost/unused' }));
