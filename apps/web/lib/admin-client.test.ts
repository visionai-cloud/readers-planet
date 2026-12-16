import { describe, expect, it, vi } from 'vitest';
import { adminSend } from './admin-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('adminSend', () => {
  it('sends JSON to the same-site admin API and gives back the answer', async () => {
    const fetchImpl = vi.fn(async () => json(201, { id: 'w1' }));
    await expect(adminSend('POST', 'works', { title: 'Mindset' }, fetchImpl)).resolves.toEqual({
      ok: true,
      data: { id: 'w1' },
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/admin/catalog/works');
    expect(init).toMatchObject({ method: 'POST', body: '{"title":"Mindset"}' });
    expect(new Headers(init.headers).get('content-type')).toBe('application/json');
  });

  it("puts the API's field problems next to the fields", async () => {
    const fetchImpl = async () =>
      json(409, {
        error: {
          code: 'CONFLICT',
          message: 'Another edition has this ISBN',
          issues: [{ path: 'body.isbn13', message: 'Another edition has this ISBN' }],
        },
      });
    await expect(adminSend('PATCH', 'editions/e1', {}, fetchImpl)).resolves.toEqual({
      ok: false,
      message: 'Another edition has this ISBN',
      errors: { isbn13: 'Another edition has this ISBN' },
    });
  });

  it('says in plain words when the session has ended, the server failed, or the network is down', async () => {
    const answer = (status: number, code: string) => async () => json(status, { error: { code, message: 'x' } });
    await expect(adminSend('POST', 'works', {}, answer(401, 'UNAUTHENTICATED'))).resolves.toMatchObject({
      message: 'You’ve been signed out. Sign in again in another tab, then save again.',
    });
    await expect(adminSend('POST', 'works', {}, answer(403, 'SIGN_IN_AGAIN'))).resolves.toMatchObject({
      message: 'You’ve been signed out. Sign in again in another tab, then save again.',
    });
    await expect(adminSend('POST', 'works', {}, answer(500, 'INTERNAL'))).resolves.toMatchObject({
      message: 'The server couldn’t save this. Try again in a moment.',
    });
    const offline = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(adminSend('POST', 'works', {}, offline)).resolves.toEqual({
      ok: false,
      message: 'The admin can’t be reached. Check your connection and try again.',
      errors: {},
    });
  });
});
