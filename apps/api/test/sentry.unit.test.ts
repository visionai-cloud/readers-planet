import { captureEvent, createTransport } from '@sentry/node';
import { afterAll, describe, expect, it } from 'vitest';
import { startSentry, stopSentry } from '../src/sentry';

const sent: string[] = [];
const transport = (options: Parameters<typeof createTransport>[0]) =>
  createTransport(options, async (request) => {
    sent.push(typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body));
    return { statusCode: 200 };
  });
afterAll(() => stopSentry());

/** The parts of a sent event these tests read. */
interface SentEvent {
  message?: string;
  exception?: { values: { value: string; stacktrace: { frames: { vars?: unknown }[] } }[] };
  request?: unknown;
}

describe('error tracking', () => {
  it('is off without a DSN', () => {
    expect(startSentry({ environment: 'test', release: 'dev', service: 'api' })).toBeUndefined();
  });

  it('sends errors with their service and route, and nothing that opens an order', async () => {
    const capture = startSentry({
      dsn: 'https://public@o1.ingest.sentry.io/1',
      environment: 'test',
      release: 'abc123',
      service: 'api',
      transport,
    })!;
    capture(new Error('the database went away'), { route: 'GET /api/v1/orders/:number' });
    // An event the SDK builds itself, from a request (an uncaught error, say), goes through the same scrubbing.
    captureEvent({
      message: 'unhandled',
      request: {
        url: 'https://readersplanet.pk/api/v1/orders/10001?token=secret',
        headers: { cookie: 'session=abc', 'user-agent': 'Mozilla/5.0' },
      },
    });
    await stopSentry();

    // Each envelope: a header line, an item header line, then the event.
    const events = sent.map((envelope) => JSON.parse(envelope.split('\n')[2]!) as SentEvent);
    const error = events.find((e) => e.exception)!;
    expect(error.exception!.values[0]!.value).toBe('the database went away');
    expect(error).toMatchObject({
      release: 'abc123',
      environment: 'test',
      tags: { service: 'api', route: 'GET /api/v1/orders/:number' },
    });
    expect(error.exception!.values[0]!.stacktrace.frames.some((f) => f.vars)).toBe(false);
    expect(events.find((e) => e.message === 'unhandled')!.request).toEqual({
      url: 'https://readersplanet.pk/api/v1/orders/10001?token=[redacted]',
      headers: { 'user-agent': 'Mozilla/5.0' },
    });
  });
});
