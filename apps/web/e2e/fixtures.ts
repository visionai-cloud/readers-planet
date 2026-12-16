import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

let tests = 0;
// Different on every run, so a rerun within the minute doesn't meet the last run's counts.
const runOctet = Math.floor(Math.random() * 250);

/**
 * Each test browses from its own client address (X-Forwarded-For, which the e2e API trusts from Next on loopback), so
 * the API's per-address limits (5 sign-ins a minute) never spill from one test, or one parallel worker, to another.
 */
export const test = base.extend({
  context: async ({ context }, use, testInfo) => {
    const n = ++tests;
    await context.setExtraHTTPHeaders({
      'x-forwarded-for': `10.${100 + testInfo.workerIndex}.${(runOctet + Math.floor(n / 250)) % 250}.${(n % 250) + 1}`,
    });
    await use(context);
  },
});
