import type { Instrumentation } from 'next';

// Runs once when the Next.js server starts, before it takes requests.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  await import('./instrumentation-node');
  const dsn = process.env.SENTRY_DSN;
  if (dsn) {
    const [Sentry, { sentryOptions }] = await Promise.all([import('@sentry/nextjs'), import('./lib/sentry')]);
    Sentry.init(sentryOptions(dsn, process.env.SENTRY_ENVIRONMENT || 'production'));
  }
}

/** Errors while rendering pages and route handlers, reported when Sentry is on. */
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!process.env.SENTRY_DSN || process.env.NEXT_RUNTIME !== 'nodejs') return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
};
