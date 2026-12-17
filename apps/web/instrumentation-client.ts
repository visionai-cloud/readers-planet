// Runs in the browser before the app starts. Error tracking loads only when the build set a DSN (it is baked into the
// bundle), and after the page has started, so it never delays the first render.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  void import('./lib/sentry-browser').then(({ startBrowserSentry }) =>
    startBrowserSentry(dsn, process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || 'production'),
  );
}
