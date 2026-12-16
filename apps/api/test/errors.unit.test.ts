import { Prisma } from '@rp/db';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/errors';

/** What the API answers when a route throws `error`. */
async function answer(error: Error) {
  const app = Fastify();
  app.setErrorHandler(errorHandler);
  app.get('/boom', async () => {
    throw error;
  });
  const res = await app.inject({ method: 'GET', url: '/boom' });
  await app.close();
  return { status: res.statusCode, body: res.json() };
}

const prismaError = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('database said no', { code, clientVersion: 'test', meta });

describe('database rule errors', () => {
  it('answer 409 when two saves race for one unique value (the pre-check passed for both)', async () => {
    expect(await answer(prismaError('P2002', { target: ['slug'] }))).toEqual({
      status: 409,
      body: { error: { code: 'CONFLICT', message: 'Someone saved the same value just now. Check and try again.' } },
    });
  });

  it('answer 400 when a check constraint, a reference or a length limit refuses the change', async () => {
    for (const code of ['P2000', 'P2003', 'P2004']) {
      const { status, body } = await answer(prismaError(code));
      expect(status, code).toBe(400);
      expect(body.error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('still hide anything else behind a 500, without the database message', async () => {
    const { status, body } = await answer(prismaError('P1001'));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('database said no');
  });

  it('answer 404 when the record was removed between the check and the write', async () => {
    expect(await answer(prismaError('P2025'))).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'This record no longer exists. Reload the page.' } },
    });
  });
});

describe('a request over its size limit', () => {
  it("answers 413 TOO_LARGE everywhere, in the route's own words when it has them", async () => {
    const app = Fastify();
    app.setErrorHandler(errorHandler);
    app.post('/plain', { bodyLimit: 10 }, async () => ({}));
    app.post('/cover', { bodyLimit: 10, config: { tooLargeMessage: 'Covers can be up to 5 MB.' } }, async () => ({}));
    const send = (url: string) =>
      app
        .inject({ method: 'POST', url, payload: { text: 'more than ten bytes' } })
        .then((r) => [r.statusCode, r.json()]);
    expect(await send('/plain')).toEqual([
      413,
      { error: { code: 'TOO_LARGE', message: 'This is more than the server takes at once.' } },
    ]);
    expect(await send('/cover')).toEqual([413, { error: { code: 'TOO_LARGE', message: 'Covers can be up to 5 MB.' } }]);
    await app.close();
  });
});
