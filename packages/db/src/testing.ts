import { execFileSync } from 'node:child_process';
import { createPrismaClient, type PrismaClient } from './index';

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
  try {
    await db.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } catch (error) {
    await db.$disconnect();
    throw error;
  }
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
    // Report the migration failure, not a cleanup failure that might follow it.
    await drop().catch(() => db.$disconnect().catch(() => {}));
    throw error;
  }
  return { url: runUrl.toString(), drop };
}

/**
 * Empties every table in a test database (keeps the migration history), so each test starts clean.
 * Refuses unless the connected database is a test one (`…_test` or `…_test_<run>`), so a script that reuses it
 * against DATABASE_URL can't wipe real data.
 */
export async function resetTables(db: PrismaClient): Promise<void> {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!row || !/_test(_[a-z0-9]+)?$/.test(row.name)) {
    throw new Error(`resetTables only runs on a test database, not ${row?.name ?? 'unknown'}`);
  }
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
}
