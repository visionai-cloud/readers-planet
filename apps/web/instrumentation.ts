// Runs once when the Next.js server starts, before it takes requests.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const [{ checkStoreConfig }, { checkSiteConfig }] = await Promise.all([import('./lib/store'), import('./lib/site')]);
  try {
    checkSiteConfig();
    checkStoreConfig();
  } catch (error) {
    // Next only logs a failing register() and then answers every request with a 500. Exit instead, so a bad setting
    // fails the deploy at startup, visibly, rather than leaving a server up that can't serve a page.
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
