import { existsSync } from 'node:fs';

/** Local development reads the repo-root .env; containers (NODE_ENV=production) get real environment variables. */
export function loadLocalEnv(): void {
  if (process.env.NODE_ENV === 'production') return;
  const rootEnv = new URL('../../../.env', import.meta.url);
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
}
