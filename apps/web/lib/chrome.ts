// The store's phone chrome, for server and client code alike.

/** Pages that have their own back bar on phones instead of the full header (each renders a BackBar). */
export const hasBackBar = (path: string) =>
  /^\/(books\/[^/]+(\/reviews?)?|authors\/[^/]+|cart|checkout|track|print)$/.test(path);

/** Pages with their own quiet header and footer instead of the store's (design: Checkout.dc.html): the checkout. */
export const hasOwnChrome = (path: string) => path === '/checkout';

/** Pages that start with a breadcrumb: on desktop the header's search sits at the end of that line (header-search.tsx). */
export const hasTrail = (path: string) =>
  /^\/(categories(\/.*)?|delivery|authors(\/[^/]+)?|books(\/[^/]+(\/reviews)?)?|help\/[^/]+|search)$/.test(path);
