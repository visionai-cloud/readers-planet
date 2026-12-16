import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { staffGet } from './staff-api';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('staffGet', () => {
  it("reads the admin API with the staff member's cookies, never cached", async () => {
    const fetchImpl = vi.fn(async () => json(200, { items: [] }));
    await expect(staffGet('v1/admin/catalog/works', 'rp.session_token=abc', fetchImpl)).resolves.toEqual({ items: [] });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/api/v1/admin/catalog/works');
    expect(init.cache).toBe('no-store');
    expect(new Headers(init.headers).get('cookie')).toBe('rp.session_token=abc');
  });

  it("turns the API's error into an ApiError", async () => {
    const fetchImpl = async () => json(404, { error: { code: 'NOT_FOUND', message: 'Book not found' } });
    await expect(staffGet('v1/admin/catalog/works/x', '', fetchImpl)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    await expect(staffGet('v1/admin/catalog/works/x', '', fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });
});
