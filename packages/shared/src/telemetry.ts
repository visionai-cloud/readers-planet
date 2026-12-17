// What reaches logs and error reports (Sentry) leaves out what would open a customer's order or identify them: the
// secret in order links, cookies, sign-in headers and request bodies. Server and browser; no dependencies.

/** A URL with the values of secret query parameters (an order link's `t` or `token`) replaced. */
export function redactSecrets(url: string): string {
  return url.replace(/([?&](?:token|t)=)[^&#]*/gi, '$1[redacted]');
}

interface ReportedEvent {
  request?: {
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    headers?: Record<string, string>;
    data?: unknown;
  };
  breadcrumbs?: { data?: Record<string, unknown> }[];
}

/** Headers worth keeping on a report: none that carry sign-in or a page address. */
const KEPT_HEADERS = new Set(['user-agent', 'accept-language']);
const URL_FIELDS = ['url', 'from', 'to'];

/** Strips an error report before it is sent (Sentry's `beforeSend`). Changes and returns the same event. */
export function scrubEvent<T extends ReportedEvent>(event: T): T {
  const request = event.request;
  if (request) {
    if (request.url) request.url = redactSecrets(request.url);
    delete request.query_string;
    delete request.cookies;
    delete request.data;
    if (request.headers) {
      request.headers = Object.fromEntries(
        Object.entries(request.headers).filter(([name]) => KEPT_HEADERS.has(name.toLowerCase())),
      );
    }
  }
  for (const crumb of event.breadcrumbs ?? []) {
    for (const field of URL_FIELDS) {
      const value = crumb.data?.[field];
      if (typeof value === 'string') crumb.data![field] = redactSecrets(value);
    }
  }
  return event;
}
