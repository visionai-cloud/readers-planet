import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

const DATABASE_URL = 'postgresql://app:s3cret-password@db.internal:5432/readers_planet';

describe('loadConfig', () => {
  it('applies defaults for everything except the database URL', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 4000,
      LOG_LEVEL: 'info',
      DATABASE_URL,
    });
  });

  it('reads the port as a number', () => {
    expect(loadConfig({ DATABASE_URL, PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects a missing or non-Postgres database URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x@y/z' })).toThrow(/DATABASE_URL/);
  });

  it('rejects bad values without echoing them, so secrets never reach logs', () => {
    let message = '';
    try {
      loadConfig({ DATABASE_URL, PORT: 'not-a-port', LOG_LEVEL: 's3cret-password' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/PORT/);
    expect(message).toMatch(/LOG_LEVEL/);
    expect(message).not.toContain('s3cret-password');
  });
});
