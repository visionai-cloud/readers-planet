import { captureException, init } from '@sentry/browser';
import { sentryOptions } from './sentry';

// The browser's share of Sentry, loaded on demand (instrumentation-client.ts, report-error.ts). The plain browser SDK:
// about 30 KB gzipped, against 85 KB for @sentry/nextjs's browser side, which the server keeps using.

export function startBrowserSentry(dsn: string, environment: string) {
  init({
    ...sentryOptions(dsn, environment),
    // Session tracking sends a request on every page view; errors don't need it.
    integrations: (defaults) => defaults.filter((integration) => integration.name !== 'BrowserSession'),
  });
}

export { captureException };
