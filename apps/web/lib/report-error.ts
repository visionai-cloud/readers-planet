// Reports an error an error page caught in the browser. Sentry loads only when a DSN was set at build time, so the
// store ships none of it otherwise.

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export async function reportError(error: Error & { digest?: string }) {
  // An error from server rendering arrives with a digest and no detail; the server reported it (onRequestError).
  if (!dsn || error.digest) return;
  const { captureException } = await import('./sentry-browser');
  captureException(error);
}
