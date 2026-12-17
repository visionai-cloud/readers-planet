import { scrubEvent } from '@rp/shared/telemetry';

// Error tracking (Sentry) for the web server and the browser: errors only, nothing about customers. Reports are also
// scrubbed of order-link secrets (`?t=`), cookies, sign-in headers and bodies before they leave.

/** Sentry.init options for the browser (instrumentation-client.ts) and the server (instrumentation.ts). */
export function sentryOptions(dsn: string, environment: string) {
  return {
    dsn,
    environment,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent', 'accept-language'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      // Variable values in stack frames could hold a phone number or an address.
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
  };
}
