import { createPrismaClient } from '@rp/db';
import { z } from 'zod';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { TEST_AUTH } from './test-env';
const db = createPrismaClient(inject('databaseUrl'));
// Port 1 on localhost refuses connections: stands in for a database that is down.
const downDb = createPrismaClient('postgresql://rp:rp@127.0.0.1:1/none?connect_timeout=1');
afterAll(() => Promise.all([db.$disconnect(), downDb.$disconnect()]));

const app = buildApp({ db, logLevel: 'silent', version: 'test', auth: TEST_AUTH });
// Routes that exist only to exercise validation and error handling.
app.post(
  '/api/v1/_test/echo',
  { schema: { body: z.object({ quantity: z.number().int().positive() }) } },
  async (req) => req.body,
);
app.get('/api/v1/_test/boom', async () => {
  throw new Error('database password is hunter2');
});
afterAll(() => app.close());

describe('GET /api/health (public, no sign-in)', () => {
  it('reports ok when the database answers', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ status: 'ok', version: 'test', checks: { database: 'ok' } });
  });

  it('reports 503 when the database is unreachable', async () => {
    const down = buildApp({ db: downDb, logLevel: 'silent', version: 'test', auth: TEST_AUTH });
    const res = await down.inject({ method: 'GET', url: '/api/health' });
    await down.close();
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'error', version: 'test', checks: { database: 'unreachable' } });
  });
});

describe('errors', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Route GET /api/v1/nope not found' } });
  });

  it('returns 400 with the failing fields when a request body is invalid', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/_test/echo', payload: { quantity: 0 } });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(body.error.issues).toEqual([expect.objectContaining({ path: 'body.quantity' })]);
  });

  it('passes a valid body through', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/_test/echo', payload: { quantity: 2 } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ quantity: 2 });
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/_test/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"quantity": ',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('BAD_REQUEST');
  });

  it('hides the details of unexpected errors', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/_test/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
    expect(res.body).not.toContain('hunter2');
  });
});
