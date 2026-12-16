import { execFileSync } from 'node:child_process';

/** The seeded database the e2e API runs against. */
export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://rp:rp@localhost:56432/readers_planet';

/** Runs SQL against the e2e database (test set-up only). */
export const sql = (statement: string) =>
  execFileSync('pnpm', ['--filter', '@rp/db', 'exec', 'prisma', 'db', 'execute', '--stdin'], {
    cwd: new URL('../../..', import.meta.url),
    env: { ...process.env, DIRECT_URL: DATABASE_URL, DATABASE_URL },
    input: statement,
    stdio: 'pipe',
  });
