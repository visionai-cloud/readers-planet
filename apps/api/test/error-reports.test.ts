import { createPrismaClient } from '@rp/db';
import { afterAll, describe, expect, inject, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { ApiProblem } from '../src/errors';
import { TEST_AUTH } from './test-env';

const db = createPrismaClient(inject('databaseUrl'));
const reportError = vi.fn();
const app = buildApp({ db, logLevel: 'silent', auth: TEST_AUTH, reportError });
const failure = new Error('the database went away');
app.get('/api/v1/test/orders/:number', async (request) => {
  if ((request.params as { number: string }).number === '1') throw new ApiProblem(409, 'ORDER_CHANGED', 'Changed');
  throw failure;
});
afterAll(async () => {
  await app.close();
  await db.$disconnect();
});

describe('error reports', () => {
  it('report server errors with the route, never the address (order links carry a secret)', async () => {
    const res = await app.inject({ url: '/api/v1/test/orders/10001?token=secret' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, {
      method: 'GET',
      route: '/api/v1/test/orders/:number',
    });
  });

  it('leave out what the API answers on purpose, and requests for routes that don’t exist', async () => {
    reportError.mockClear();
    expect((await app.inject({ url: '/api/v1/test/orders/1' })).statusCode).toBe(409);
    expect((await app.inject({ url: '/api/v1/nowhere' })).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/orders',
          payload: '{bad',
          headers: { 'content-type': 'application/json' },
        })
      ).statusCode,
    ).toBe(400);
    expect(reportError).not.toHaveBeenCalled();
  });
});
