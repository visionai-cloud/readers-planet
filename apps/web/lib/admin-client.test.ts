import { describe, expect, it, vi } from 'vitest';
import { adminApi, adminSend, adminUpload } from './admin-client';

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
      code: 'CONFLICT',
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
    await expect(adminSend('POST', 'works', {}, answer(503, 'COVERS_UNAVAILABLE'))).resolves.toMatchObject({
      message: 'x',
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

describe('adminUpload', () => {
  it('sends the file itself with its own type, and gives back the answer', async () => {
    const fetchImpl = vi.fn(async () => json(200, { coverPath: 'editions/e1/abc.jpg' }));
    const file = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    await expect(adminUpload('editions/e1/cover', file, fetchImpl)).resolves.toEqual({
      ok: true,
      data: { coverPath: 'editions/e1/abc.jpg' },
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/admin/catalog/editions/e1/cover');
    expect(init.method).toBe('PUT');
    expect(init.body).toBe(file);
    expect(new Headers(init.headers).get('content-type')).toBe('image/jpeg');
  });

  it('sends a file of unknown type as plain bytes (the API reads the type from the file)', async () => {
    const fetchImpl = vi.fn(async () => json(200, { coverPath: 'editions/e1/abc.webp' }));
    await adminUpload('editions/e1/cover', new Blob([new Uint8Array([1])]), fetchImpl);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('content-type')).toBe('application/octet-stream');
  });

  it("says what was wrong with the file in the API's words", async () => {
    const fetchImpl = async () =>
      json(413, { error: { code: 'TOO_LARGE', message: 'Covers can be up to 5 MB. Save it smaller and try again.' } });
    await expect(
      adminUpload('editions/e1/cover', new Blob(['x'], { type: 'image/png' }), fetchImpl),
    ).resolves.toMatchObject({
      ok: false,
      message: 'Covers can be up to 5 MB. Save it smaller and try again.',
    });
  });
});

describe('adminSend DELETE', () => {
  it('sends no body and no content type', async () => {
    const fetchImpl = vi.fn(async () => json(200, { coverPath: null }));
    await expect(adminSend('DELETE', 'editions/e1/cover', undefined, fetchImpl)).resolves.toEqual({
      ok: true,
      data: { coverPath: null },
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
    expect(new Headers(init.headers).has('content-type')).toBe(false);
  });
});

describe('adminApi', () => {
  it('reaches the whole admin API, not only the catalog', async () => {
    const fetchImpl = vi.fn(async () => json(200, { id: 'o1' }));
    await adminApi('POST', 'orders/o1/confirm', {}, fetchImpl);
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('/api/v1/admin/orders/o1/confirm');
  });
});

describe('a failed admin request', () => {
  it('carries the API’s error code, for the page to act on', async () => {
    const fetchImpl = async () => json(409, { error: { code: 'ORDER_CHANGED', message: 'Changed' } });
    await expect(adminApi('POST', 'orders/o1/confirm', {}, fetchImpl)).resolves.toMatchObject({
      ok: false,
      code: 'ORDER_CHANGED',
    });
  });

  it('carries what else the error says (the stock as it is now), apart from the words and fields', async () => {
    const fetchImpl = async () =>
      json(409, { error: { code: 'STOCK_CHANGED', message: 'Changed to 11', stockQty: 11 } });
    const res = await adminApi('PUT', 'catalog/editions/e1/stock', { stockQty: 5, was: 12 }, fetchImpl);
    expect(res).toEqual({
      ok: false,
      code: 'STOCK_CHANGED',
      message: 'Changed to 11',
      errors: {},
      details: { stockQty: 11 },
    });
    const plain = await adminApi('PUT', 'x', {}, async () => json(409, { error: { code: 'C', message: 'm' } }));
    expect(plain).not.toHaveProperty('details');
  });
});
