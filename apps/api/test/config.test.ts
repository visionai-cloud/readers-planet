import { describe, expect, it } from 'vitest';
import { authSettings, coverStore, loadConfig, loadWorkerConfig, mailer } from '../src/config';

const DATABASE_URL = 'postgresql://app:s3cret-password@db.internal:5432/readers_planet';

describe('loadConfig', () => {
  it('applies defaults for everything except the database URL', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 4000,
      LOG_LEVEL: 'info',
      DATABASE_URL,
      DB_POOL_MAX: 10,
      BETTER_AUTH_SECRET: expect.any(String),
      SITE_URL: 'http://localhost:3000',
      TRUST_PROXY: false,
      SENTRY_ENVIRONMENT: 'development',
    });
  });

  it('reads the port as a number', () => {
    expect(loadConfig({ DATABASE_URL, PORT: '8080' }).PORT).toBe(8080);
  });

  it('caps the database pool between 1 and 50 connections (the Supabase instance allows 60 in total)', () => {
    expect(loadConfig({ DATABASE_URL, DB_POOL_MAX: '5' }).DB_POOL_MAX).toBe(5);
    expect(() => loadConfig({ DATABASE_URL, DB_POOL_MAX: '0' })).toThrow(/DB_POOL_MAX/);
    expect(() => loadConfig({ DATABASE_URL, DB_POOL_MAX: '80' })).toThrow(/DB_POOL_MAX/);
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

  it('requires a real auth secret and the site address in production, and accepts them', () => {
    const SECRET = 'x'.repeat(32);
    expect(() => loadConfig({ DATABASE_URL, NODE_ENV: 'production', SITE_URL: 'https://readersplanet.pk' })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
    expect(() => loadConfig({ DATABASE_URL, NODE_ENV: 'production', BETTER_AUTH_SECRET: SECRET })).toThrow(/SITE_URL/);
    expect(() =>
      loadConfig({
        DATABASE_URL,
        NODE_ENV: 'production',
        BETTER_AUTH_SECRET: 'short',
        SITE_URL: 'https://readersplanet.pk',
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);
    expect(
      loadConfig({
        DATABASE_URL,
        NODE_ENV: 'production',
        BETTER_AUTH_SECRET: SECRET,
        SITE_URL: 'https://readersplanet.pk/',
      }),
    ).toMatchObject({ BETTER_AUTH_SECRET: SECRET, SITE_URL: 'https://readersplanet.pk' });
  });

  it('gives development a local auth secret, never production', () => {
    expect(loadConfig({ DATABASE_URL }).BETTER_AUTH_SECRET.length).toBeGreaterThanOrEqual(32);
  });

  it('reads which proxies to trust for the client address: off, on, or a list of addresses and ranges', () => {
    expect(loadConfig({ DATABASE_URL, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
    expect(loadConfig({ DATABASE_URL, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(loadConfig({ DATABASE_URL, TRUST_PROXY: 'loopback, uniquelocal' }).TRUST_PROXY).toBe(
      'loopback, uniquelocal',
    );
  });

  it('turns secure cookies on from the site address being https, so a plain-http stack can still sign in', () => {
    const SECRET = 'x'.repeat(32);
    const prod = (SITE_URL: string) =>
      authSettings(loadConfig({ DATABASE_URL, NODE_ENV: 'production', BETTER_AUTH_SECRET: SECRET, SITE_URL }));
    expect(prod('https://readersplanet.pk')).toEqual({
      secret: SECRET,
      siteUrl: 'https://readersplanet.pk',
      secureCookies: true,
    });
    expect(prod('http://192.168.1.20:8080').secureCookies).toBe(false);
    expect(authSettings(loadConfig({ DATABASE_URL })).secureCookies).toBe(false);
  });

  it('takes the Supabase URL and server key together for cover uploads, or neither', () => {
    const db = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };
    expect(coverStore(loadConfig(db))).toBeUndefined();
    const both = loadConfig({
      ...db,
      SUPABASE_URL: 'https://abc.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'k'.repeat(40),
    });
    expect(coverStore(both)).toBeDefined();
    expect(() => loadConfig({ ...db, SUPABASE_URL: 'https://abc.supabase.co' })).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(() => loadConfig({ ...db, SUPABASE_SERVICE_ROLE_KEY: 'k'.repeat(40) })).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    // Compose passes unset variables as empty strings: the same as not set.
    expect(coverStore(loadConfig({ ...db, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' }))).toBeUndefined();
  });

  it('sends customer email through Resend with a key and sender together, or an outbox file outside production', () => {
    const db = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };
    expect(mailer(loadConfig(db))).toBeUndefined();
    expect(
      mailer(loadConfig({ ...db, RESEND_API_KEY: 're_' + 'k'.repeat(20), EMAIL_FROM: 'RP <a@rp.pk>' })),
    ).toBeDefined();
    expect(() => loadConfig({ ...db, RESEND_API_KEY: 're_' + 'k'.repeat(20) })).toThrow(/EMAIL_FROM/);
    expect(() => loadConfig({ ...db, EMAIL_FROM: 'RP <a@rp.pk>' })).toThrow(/EMAIL_FROM/);
    expect(mailer(loadConfig({ ...db, EMAIL_OUTBOX: '/tmp/outbox.jsonl' }))).toBeDefined();
    const production = {
      ...db,
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: 's'.repeat(40),
      SITE_URL: 'https://readersplanet.pk',
    };
    expect(() => loadConfig({ ...production, EMAIL_OUTBOX: '/tmp/outbox.jsonl' })).toThrow(/EMAIL_OUTBOX/);
    expect(mailer(loadConfig(production))).toBeUndefined();
  });

  it('reads error tracking settings for the API and the worker: off without a DSN, a bad one refused', () => {
    expect(loadConfig({ DATABASE_URL, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
    const dsn = 'https://abc123@o1.ingest.de.sentry.io/456';
    expect(loadConfig({ DATABASE_URL, SENTRY_DSN: dsn, SENTRY_ENVIRONMENT: 'staging' })).toMatchObject({
      SENTRY_DSN: dsn,
      SENTRY_ENVIRONMENT: 'staging',
    });
    expect(
      loadConfig({ DATABASE_URL, NODE_ENV: 'production', BETTER_AUTH_SECRET: 'x'.repeat(40), SITE_URL: 'https://a.pk' })
        .SENTRY_ENVIRONMENT,
    ).toBe('production');
    expect(() => loadConfig({ DATABASE_URL, SENTRY_DSN: 'not a dsn' })).toThrow(/SENTRY_DSN/);
    expect(loadWorkerConfig({ DATABASE_URL, SENTRY_DSN: dsn })).toMatchObject({
      SENTRY_DSN: dsn,
      SENTRY_ENVIRONMENT: 'development',
    });
  });

  it('asks the worker only for the database, even in production, and reports problems the same way', () => {
    expect(loadWorkerConfig({ DATABASE_URL, NODE_ENV: 'production' })).toEqual({
      NODE_ENV: 'production',
      LOG_LEVEL: 'info',
      DATABASE_URL,
      DB_POOL_MAX: 3,
      SENTRY_ENVIRONMENT: 'production',
    });
    expect(() => loadWorkerConfig({ DATABASE_URL: 'mysql://x' })).toThrow(/^Invalid environment:\n {2}DATABASE_URL/);
    expect(() => loadWorkerConfig({ DATABASE_URL: 'mysql://x' })).not.toThrow(/mysql/);
  });
});
