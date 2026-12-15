import type { TestProject } from 'vitest/node';
import { createTestDatabase } from '../src/testing';
import { TEST_DATABASE_URL } from './test-db';

/** One fresh, migrated database per test run, dropped at the end (see src/testing.ts). */
export default async function setup(project: TestProject) {
  const { url, drop } = await createTestDatabase(TEST_DATABASE_URL);
  project.provide('databaseUrl', url);
  return drop;
}
