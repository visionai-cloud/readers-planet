import type { Page } from '@playwright/test';

/**
 * Pages that the next PR of Phase 2 adds (book pages, author pages, search). Until then Next's link prefetching gets
 * a 404 for them. Remove each pattern when its page lands.
 */
const PENDING_ROUTES = [/^\/books\/[^/]+$/, /^\/authors\//, /^\/search$/];

/** Collects page errors and failed requests, except prefetches of the pending routes above. */
export function watchForErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() < 400) return;
    const path = new URL(r.url()).pathname;
    if (!PENDING_ROUTES.some((p) => p.test(path))) errors.push(`${r.status()} ${r.url()}`);
  });
  page.on('console', (m) => {
    // Failed requests are reported (and filtered) above.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
  });
  return errors;
}
