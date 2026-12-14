import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';
import { createPrismaClient } from '../src/index';
import { TEST_DATABASE_URL } from './test-db';

/**
 * Creates a fresh database for this test run, applies every migration with `migrate deploy`,
 * and drops that same database when the run ends. Nothing that existed before is reset.
 */
export default async function setup(project: TestProject) {
  const admin = new URL(TEST_DATABASE_URL);
  const name = `${admin.pathname.slice(1)}_${Date.now().toString(36)}${process.pid}`;
  const runUrl = new URL(TEST_DATABASE_URL);
  runUrl.pathname = '/' + name;

  const db = createPrismaClient(admin.toString());
  await db.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  try {
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DIRECT_URL: runUrl.toString(), DATABASE_URL: runUrl.toString() },
      stdio: 'pipe',
    });
  } catch (error) {
    await db.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
    await db.$disconnect();
    throw error;
  }
  project.provide('databaseUrl', runUrl.toString());

  return async () => {
    await db.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await db.$disconnect();
  };
}
