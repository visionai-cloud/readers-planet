import { afterEach, describe, expect, it, vi } from 'vitest';
import { sentryOptions } from './sentry';

const captureException = vi.fn();
vi.mock('./sentry-browser', () => ({ captureException }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  captureException.mockClear();
});

describe('sentryOptions', () => {
  it('collects nothing about customers, and scrubs order-link secrets from every report', () => {
    const options = sentryOptions('https://key@o1.ingest.sentry.io/2', 'production');
    expect(options).toMatchObject({
      dsn: 'https://key@o1.ingest.sentry.io/2',
      environment: 'production',
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpBodies: [],
        urlQueryParams: false,
        stackFrameVariables: false,
      },
    });
    const event = { request: { url: 'https://readersplanet.pk/orders/10001?t=secret', headers: { cookie: 'a=b' } } };
    expect(options.beforeSend(event)).toEqual({
      request: { url: 'https://readersplanet.pk/orders/10001?t=[redacted]', headers: {} },
    });
  });
});

describe('reportError', () => {
  it('sends errors raised in the browser when Sentry is on', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/2');
    const { reportError } = await import('./report-error');
    const error = new Error('render failed');
    await reportError(error);
    expect(captureException).toHaveBeenCalledExactlyOnceWith(error);
  });

  it('skips errors from the server (the server reported them) and does nothing when Sentry is off', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/2');
    let { reportError } = await import('./report-error');
    await reportError(
      Object.assign(new Error('An error occurred in the Server Components render.'), { digest: '123' }),
    );
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
    ({ reportError } = await import('./report-error'));
    await reportError(new Error('render failed'));
    expect(captureException).not.toHaveBeenCalled();
  });
});
