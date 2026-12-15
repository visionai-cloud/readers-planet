import { checkSiteConfig } from './lib/site';
import { checkStoreConfig } from './lib/store';

// Startup checks, Node.js runtime only (instrumentation.ts loads this file there).
try {
  checkSiteConfig();
  checkStoreConfig();
} catch (error) {
  // Next only logs a failing register() and then answers every request with a 500. Exit instead, so a bad setting
  // fails the deploy at startup, visibly, rather than leaving a server up that can't serve a page.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
