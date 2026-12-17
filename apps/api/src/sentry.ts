import { scrubEvent } from '@rp/shared/telemetry';
import * as Sentry from '@sentry/node';

// Error tracking (Sentry), for the API and the worker. Off unless SENTRY_DSN is set. Errors only: no performance
// tracing and no personal data; every report is scrubbed of order-link secrets, cookies, sign-in headers and bodies.

export interface SentrySettings {
  dsn?: string;
  environment: string;
  /** The deployed version (APP_VERSION), so an error points at the code that raised it. */
  release: string;
  service: 'api' | 'worker';
  /** Tests send reports here instead of to Sentry. */
  transport?: Sentry.NodeOptions['transport'];
}

/** Reports an error with tags to search by (route, job). */
export type CaptureError = (error: unknown, tags: Record<string, string>) => void;

/** Starts Sentry when a DSN is set; returns how to report an error, or undefined when it is off. */
export function startSentry({
  dsn,
  environment,
  release,
  service,
  transport,
}: SentrySettings): CaptureError | undefined {
  if (!dsn) return undefined;
  Sentry.init({
    dsn,
    environment,
    release,
    // Nothing about customers: no user details, cookies, query strings (order links' secrets) or bodies, and only
    // the headers that say which browser. scrubEvent below strips the same again from every report.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent', 'accept-language'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
    },
    // Variable values in stack frames could hold a phone number or an address.
    includeLocalVariables: false,
    // The bundle loads its modules before Sentry starts; there is nothing to instrument at load time.
    enableRuntimeChannelInjection: false,
    initialScope: { tags: { service } },
    beforeSend: (event) => scrubEvent(event),
    ...(transport ? { transport } : {}),
  });
  return (error, tags) => void Sentry.captureException(error, { tags });
}

/** Sends what is queued (up to 2 seconds), then stops. Call on shutdown. */
export const stopSentry = () => Sentry.close(2_000);
