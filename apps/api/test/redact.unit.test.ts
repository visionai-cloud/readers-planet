import { describe, expect, it } from 'vitest';
import { redactSecrets } from '../src/redact';

describe('redactSecrets', () => {
  it('replaces secret query values and keeps the rest of the URL', () => {
    expect(redactSecrets('/api/v1/orders/10001?token=abc_DEF-123')).toBe('/api/v1/orders/10001?token=[redacted]');
    expect(redactSecrets('/orders/10001?x=1&t=abc&y=2')).toBe('/orders/10001?x=1&t=[redacted]&y=2');
    expect(redactSecrets('/api/v1/works?q=token')).toBe('/api/v1/works?q=token');
  });
});
