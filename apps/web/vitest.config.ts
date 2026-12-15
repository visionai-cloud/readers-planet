import { defineConfig } from 'vitest/config';

// Unit tests only; browser flows are Playwright tests in e2e/.
export default defineConfig({
  // tsconfig keeps JSX as-is for Next; tests that import components need it compiled.
  oxc: { jsx: { runtime: 'automatic' } },
  test: { include: ['lib/**/*.test.ts', 'components/**/*.test.ts'] },
});
