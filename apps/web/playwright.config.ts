import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run the production builds (`pnpm e2e` builds both) against a real API and a migrated, seeded
// database: E2E_DATABASE_URL, or the local Compose Postgres. Never point this at Supabase.
const databaseUrl = process.env.E2E_DATABASE_URL ?? 'postgresql://rp:rp@localhost:56432/readers_planet';

// A stand-in for Supabase Storage and Resend (e2e/fake-storage.mjs), so uploads and email run end to end without them.
const FAKE_STORAGE = 'http://localhost:54999';
const FAKE_STORAGE_KEY = 'e2e-only-service-role-key';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testIgnore:
        /admin-books|admin-catalog|admin-orders|bank-transfer|checkout|print|content|account|show-more|discounts|also-bought|rating-filter|look-inside/,
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore:
        /admin-books|admin-catalog|admin-orders|bank-transfer|checkout|print|content|account|show-more|discounts|also-bought|rating-filter|look-inside/,
    },
    // Adds books and takes stock: runs after the rest, whose book counts and stock it would otherwise change.
    // If any of those fail, this is skipped and the run is already red. Alone: `--project catalog-editing --no-deps`.
    {
      name: 'catalog-editing',
      use: { ...devices['Desktop Chrome'] },
      testMatch:
        /admin-books|admin-catalog|admin-orders|bank-transfer|checkout|print|content|account|show-more|discounts|also-bought|rating-filter|look-inside/,
      dependencies: ['mobile', 'desktop'],
      fullyParallel: false,
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @rp/api start',
      url: 'http://localhost:4000/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        NODE_ENV: 'production',
        PORT: '4000',
        DATABASE_URL: databaseUrl,
        DIRECT_URL: databaseUrl,
        // Test-only sign-in settings: the API runs in production mode here, which requires both.
        BETTER_AUTH_SECRET: 'e2e-only-secret-'.padEnd(40, 'x'),
        SITE_URL: 'http://localhost:3000',
        // Cover uploads go to the fake Storage below.
        // Each test passes its own client address (X-Forwarded-For through Next), so sign-in limits don't spill over.
        TRUST_PROXY: 'loopback',
        SUPABASE_URL: FAKE_STORAGE,
        SUPABASE_SERVICE_ROLE_KEY: FAKE_STORAGE_KEY,
        // Password reset email goes to the same stand-in, as it would to Resend.
        RESEND_API_URL: `${FAKE_STORAGE}/emails`,
        RESEND_API_KEY: FAKE_STORAGE_KEY,
        EMAIL_FROM: 'Readers Planet <test@readersplanet.local>',
      },
    },
    {
      command: 'node e2e/fake-storage.mjs',
      url: `${FAKE_STORAGE}/health`,
      reuseExistingServer: !process.env.CI,
      env: { PORT: '54999', SERVICE_KEY: FAKE_STORAGE_KEY },
    },
    {
      command: 'pnpm start',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      // A sample number, so the WhatsApp links render and can be checked.
      env: {
        API_INTERNAL_URL: 'http://localhost:4000',
        SITE_URL: 'http://localhost:3000',
        WHATSAPP_NUMBER: '0300 1234567',
      },
    },
  ],
});
