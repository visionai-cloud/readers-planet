import { execFileSync } from 'node:child_process';
import { createPrismaClient } from './index';

/**
 * Test support: creates a fresh database for one test run, applies every migration with `migrate deploy`,
 * and returns its URL plus a `drop()` that removes that same database. Nothing that existed before is reset.
 * `adminUrl` must point at a database whose name ends in _test; the new one is named `<that>_<run id>`.
 */
export async function createTestDatabase(adminUrl: string): Promise<{ url: string; drop: () => Promise<void> }> {
  const admin = new URL(adminUrl);
  if (!admin.pathname.endsWith('_test')) throw new Error(`Test database URL must end in _test, got ${admin.pathname}`);
  const name = `${admin.pathname.slice(1)}_${Date.now().toString(36)}${process.pid}`;
  const runUrl = new URL(adminUrl);
  runUrl.pathname = '/' + name;

  const db = createPrismaClient(admin.toString());
  await db.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  const drop = async () => {
    await db.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await db.$disconnect();
  };
  try {
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DIRECT_URL: runUrl.toString(), DATABASE_URL: runUrl.toString() },
      stdio: 'pipe',
    });
  } catch (error) {
    await drop();
    throw error;
  }
  return { url: runUrl.toString(), drop };
}
