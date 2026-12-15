import { defineConfig } from 'vitest/config';

// Integration tests run against a fresh Postgres database per run (see test/global-setup.ts).
export default defineConfig({
  test: {
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
