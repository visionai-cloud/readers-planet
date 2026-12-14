import { defineConfig } from 'vitest/config';

// Integration tests: they reset TEST_DATABASE_URL (a *_test database) and run against real Postgres.
export default defineConfig({
  test: {
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
