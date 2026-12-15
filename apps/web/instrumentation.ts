// Runs once when the Next.js server starts, before it takes requests.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./instrumentation-node');
}
