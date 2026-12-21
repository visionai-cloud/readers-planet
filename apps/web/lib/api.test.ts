import { notFound } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiGet,
  getCards,
  getCustomerOrder,
  getListingWorks,
  NO_STORE_CONTENT,
  optional,
  orNotFound,
  worksPath,
} from './api';

const requestTime = async () => {};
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
    await expect(apiGet('v1/categories', { revalidate: 60, fetchImpl, requestTime })).resolves.toEqual({
      categories: [],
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit & { next: unknown }];
    expect(url).toBe('http://localhost:4000/api/v1/categories');
    expect(init.next).toEqual({ revalidate: 60, tags: ['catalog'] });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('makes the page render at request time before calling the API (the build has no API)', async () => {
    const calls: string[] = [];
    const fetchImpl = async () => {
      calls.push('fetch');
      return json(200, {});
    };
    await apiGet('v1/categories', { fetchImpl, requestTime: async () => void calls.push('connection') });
    expect(calls).toEqual(['connection', 'fetch']);
  });

  it("turns the API's error body into an ApiError", async () => {
    const fetchImpl = async () => json(404, { error: { code: 'NOT_FOUND', message: 'Category x not found' } });
    const error = await apiGet('v1/works?category=x', { fetchImpl, requestTime }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'Category x not found' });
  });

  it("reports a renamed book's new address instead of following the redirect (the page must redirect too)", async () => {
    const fetchImpl = vi.fn(async () =>
      json(301, { error: { code: 'MOVED', message: 'Book old is now at new-title', slug: 'new-title' } }),
    );
    const error = await apiGet('v1/works/old', { fetchImpl, requestTime }).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 301, code: 'MOVED', slug: 'new-title' });
    expect((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].redirect).toBe('manual');
  });

  it('still gives an ApiError when the error body is not JSON (a proxy error page)', async () => {
    const fetchImpl = async () => new Response('<html>Bad gateway</html>', { status: 502, statusText: 'Bad Gateway' });
    await expect(apiGet('v1/categories', { fetchImpl, requestTime })).rejects.toMatchObject({
      status: 502,
      code: 'HTTP_502',
    });
  });
});

describe('optional', () => {
  it('logs an API failure and gives null, so the rest of the page still renders', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(optional(Promise.reject(new ApiError(500, 'INTERNAL', 'boom')), 'the shelf')).resolves.toBeNull();
    expect(log).toHaveBeenCalledWith('Could not load the shelf', expect.any(ApiError));
    log.mockRestore();
  });

  it("passes the value through, and rethrows Next's own control-flow errors instead of swallowing them", async () => {
    await expect(optional(Promise.resolve([1]), 'x')).resolves.toEqual([1]);
    const signal = (() => {
      try {
        notFound();
      } catch (e) {
        return e;
      }
    })();
    await expect(optional(Promise.reject(signal), 'x')).rejects.toBe(signal);
  });
});

describe('orNotFound', () => {
  it("shows Next's 404 page when the API says not found (unknown category, page past the end)", async () => {
    const error = await orNotFound(Promise.reject(new ApiError(404, 'NOT_FOUND', 'Category x not found'))).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({ digest: expect.stringContaining('404') });
  });

  it('redirects permanently to the new address when the API says the thing moved', async () => {
    const moved = new ApiError(301, 'MOVED', 'Book old is now at new-title', 'new-title');
    const error = await orNotFound(Promise.reject(moved), (slug) => `/books/${slug}`).catch((e: unknown) => e);
    expect(error).toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;replace;\/books\/new-title;308;/) });
    // Without somewhere to send it, a move is just another error.
    await expect(orNotFound(Promise.reject(moved))).rejects.toBe(moved);
  });

  it('passes other errors and values through', async () => {
    const failure = new ApiError(500, 'INTERNAL', 'boom');
    await expect(orNotFound(Promise.reject(failure))).rejects.toBe(failure);
    await expect(orNotFound(Promise.resolve(1))).resolves.toBe(1);
  });
});

describe('getCustomerOrder', () => {
  it('reads the order with its secret, never cached, and gives null for a wrong number or secret', async () => {
    const fetchImpl = vi.fn(async () => json(200, { number: 10001 }));
    await expect(getCustomerOrder(10001, 'a b', { fetchImpl, requestTime })).resolves.toEqual({ number: 10001 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:4000/api/v1/orders/10001?token=a+b');
    expect(init.cache).toBe('no-store');
    await expect(
      getCustomerOrder(10001, 't', { fetchImpl: async () => json(404, {}), requestTime }),
    ).resolves.toBeNull();
    await expect(
      getCustomerOrder(10001, 't', { fetchImpl: async () => json(500, { error: { code: 'INTERNAL' } }), requestTime }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});

describe('NO_STORE_CONTENT', () => {
  it('has every store detail unset and no pages, so nothing unconfirmed is shown when the API fails', () => {
    expect(NO_STORE_CONTENT.pages).toEqual([]);
    expect(Object.values(NO_STORE_CONTENT.settings).every((v) => v === null)).toBe(true);
    expect(Object.keys(NO_STORE_CONTENT.settings)).toContain('returnDays');
  });
});

describe('getCards', () => {
  it('asks for the books in order and keeps nothing in the data cache (each guest’s list is its own)', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ items: [{ slug: 'dune' }] })) as unknown as typeof fetch &
      ReturnType<typeof vi.fn>;
    await expect(getCards(['dune', 'ikigai'], { fetchImpl, requestTime })).resolves.toEqual([{ slug: 'dune' }]);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit & { next: { revalidate: number } }];
    expect(url).toBe('http://localhost:4000/api/v1/cards?slugs=dune%2Cikigai');
    expect(init.next.revalidate).toBe(0);
  });

  it('asks nothing for an empty list', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    await expect(getCards([], { fetchImpl, requestTime })).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('getListingWorks', () => {
  const page = (n: number, pageCount: number) =>
    ({ items: [{ slug: `p${n}` }], total: pageCount, pageCount, page: n, facets: n === 1 ? {} : undefined }) as never;

  it('gives one page, or with Show more books pages 1 to N together, page 1 first and the counts from it', async () => {
    const fetchPage = vi.fn(async (q: { page?: number }) => page(q.page ?? 1, 5));
    const one = await getListingWorks({ page: 1 }, undefined, fetchPage);
    expect(one.items.map((i: { slug: string }) => i.slug)).toEqual(['p1']);
    const three = await getListingWorks({ page: 1 }, 3, fetchPage);
    expect(three.items.map((i: { slug: string }) => i.slug)).toEqual(['p1', 'p2', 'p3']);
    expect(three).toMatchObject({ page: 1, total: 5, facets: {} });
    // Later pages don't need the filter counts.
    expect(fetchPage).toHaveBeenLastCalledWith({ page: 3, facets: false });
  });

  it('stops at the last page there is', async () => {
    const fetchPage = vi.fn(async (q: { page?: number }) => page(q.page ?? 1, 2));
    const all = await getListingWorks({ page: 1 }, 6, fetchPage);
    expect(all.items).toHaveLength(2);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });
});
