import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, worksPath } from './api';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('worksPath', () => {
  it('sends only the parameters that are set, lists comma-separated', () => {
    expect(worksPath({})).toBe('v1/works');
    expect(worksPath({ sort: 'newest', pageSize: 12, facets: false })).toBe(
      'v1/works?sort=newest&pageSize=12&facets=false',
    );
    expect(worksPath({ language: ['ur'], availability: ['preorder'], category: 'fiction/classics' })).toBe(
      'v1/works?language=ur&availability=preorder&category=fiction%2Fclassics',
    );
  });
});

describe('apiGet', () => {
  it('calls the API over the internal network, cached for the given time under the catalog tag', async () => {
    const fetchImpl = vi.fn(async () => json(200, { categories: [] }));
    await expect(apiGet('v1/categories', { revalidate: 60, fetchImpl })).resolves.toEqual({ categories: [] });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit & { next: unknown }];
    expect(url).toBe('http://localhost:4000/api/v1/categories');
    expect(init.next).toEqual({ revalidate: 60, tags: ['catalog'] });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("turns the API's error body into an ApiError", async () => {
    const fetchImpl = async () => json(404, { error: { code: 'NOT_FOUND', message: 'Category x not found' } });
    const error = await apiGet('v1/works?category=x', { fetchImpl }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'Category x not found' });
  });

  it('still gives an ApiError when the error body is not JSON (a proxy error page)', async () => {
    const fetchImpl = async () => new Response('<html>Bad gateway</html>', { status: 502, statusText: 'Bad Gateway' });
    await expect(apiGet('v1/categories', { fetchImpl })).rejects.toMatchObject({ status: 502, code: 'HTTP_502' });
  });
});
