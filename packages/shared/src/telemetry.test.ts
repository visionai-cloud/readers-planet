import { describe, expect, it } from 'vitest';
import { redactSecrets, scrubEvent } from './telemetry';

describe('redactSecrets', () => {
  it('replaces secret query values and keeps the rest of the URL', () => {
    expect(redactSecrets('/api/v1/orders/10001?token=abc_DEF-123')).toBe('/api/v1/orders/10001?token=[redacted]');
    expect(redactSecrets('/orders/10001?x=1&t=abc&y=2')).toBe('/orders/10001?x=1&t=[redacted]&y=2');
    expect(redactSecrets('https://readersplanet.pk/orders/10001?T=abc#top')).toBe(
      'https://readersplanet.pk/orders/10001?T=[redacted]#top',
    );
    expect(redactSecrets('/api/v1/works?q=token')).toBe('/api/v1/works?q=token');
  });
});

describe('scrubEvent', () => {
  it('keeps order links’ secrets, cookies, sign-in headers and request bodies out of error reports', () => {
    const event = {
      message: 'boom',
      request: {
        url: 'https://readersplanet.pk/orders/10001?t=secret',
        query_string: 't=secret',
        cookies: { session: 'abc' },
        headers: { cookie: 'session=abc', authorization: 'Bearer x', 'user-agent': 'Mozilla/5.0', referer: 'x?t=s' },
        data: { phone: '+923001234567' },
      },
      breadcrumbs: [
        { category: 'navigation', data: { from: '/checkout', to: '/orders/10001?t=secret' } },
        { category: 'fetch', data: { url: '/api/v1/orders/10001/receipt?token=secret', method: 'POST' } },
        { category: 'console', message: 'hello' },
      ],
    };
    expect(scrubEvent(event)).toEqual({
      message: 'boom',
      request: {
        url: 'https://readersplanet.pk/orders/10001?t=[redacted]',
        headers: { 'user-agent': 'Mozilla/5.0' },
      },
      breadcrumbs: [
        { category: 'navigation', data: { from: '/checkout', to: '/orders/10001?t=[redacted]' } },
        { category: 'fetch', data: { url: '/api/v1/orders/10001/receipt?token=[redacted]', method: 'POST' } },
        { category: 'console', message: 'hello' },
      ],
    });
  });

  it('leaves an event without a request alone', () => {
    expect(scrubEvent({ message: 'job failed', breadcrumbs: [] })).toEqual({ message: 'job failed', breadcrumbs: [] });
  });
});
