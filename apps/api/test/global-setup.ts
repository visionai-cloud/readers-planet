import { createTestDatabase } from '@rp/db/testing';
import type { TestProject } from 'vitest/node';
import { TEST_DATABASE_URL } from './test-env';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** One fresh, migrated database per test run, dropped at the end. */
export default async function setup(project: TestProject) {
  const { url, drop } = await createTestDatabase(TEST_DATABASE_URL);
  project.provide('databaseUrl', url);
  return drop;
}
