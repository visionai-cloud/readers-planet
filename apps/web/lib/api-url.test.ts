import { describe, expect, it } from 'vitest';
import { apiUrl } from './api-url';

describe('apiUrl', () => {
  it('uses the internal API address on the server', () => {
    expect(apiUrl('/v1/books', { server: true, internalBase: 'http://api:4000' })).toBe('http://api:4000/api/v1/books');
  });

  it('uses a same-origin path in the browser, so cookies stay first-party', () => {
    expect(apiUrl('/v1/books', { server: false, internalBase: 'http://api:4000' })).toBe('/api/v1/books');
  });

  it('accepts paths with or without a leading slash and keeps the query string', () => {
    expect(apiUrl('v1/search?q=atomic', { server: false })).toBe('/api/v1/search?q=atomic');
  });

  it('trims a trailing slash on the internal base', () => {
    expect(apiUrl('/health', { server: true, internalBase: 'http://localhost:4000/' })).toBe(
      'http://localhost:4000/api/health',
    );
  });
});
