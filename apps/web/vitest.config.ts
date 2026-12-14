import { defineConfig } from 'vitest/config';

// Unit tests only; browser flows are Playwright tests in e2e/.
export default defineConfig({
  test: { include: ['lib/**/*.test.ts'] },
});
