import type { CategoryNode, WorkList } from '@rp/shared/catalog';
import { cache } from 'react';
import { apiUrl } from './api-url';
import { browsableCategories } from './categories';

/** A non-2xx answer from the API, with its error code (docs/API.md: `{ error: { code, message } }`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The API's own cache is 60 s (docs/API.md); caching longer here would only show staler data. */
const CATALOG_TTL = 60;

/**
 * GET from the API, from a server component. The answer is kept in Next's data cache for `revalidate` seconds under
 * the `catalog` tag (catalog edits will revalidate it), so pages rendered per request don't each call the API.
 */
export async function apiGet<T>(
  path: string,
  { revalidate = CATALOG_TTL, fetchImpl = fetch }: { revalidate?: number; fetchImpl?: typeof fetch } = {},
): Promise<T> {
  const res = await fetchImpl(apiUrl(path, { server: true }), {
    headers: { accept: 'application/json' },
    next: { revalidate, tags: ['catalog'] },
    // Internal network: anything slower than this is an outage, and the page should say so rather than hang.
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(res.status, body?.error?.code ?? `HTTP_${res.status}`, body?.error?.message ?? res.statusText);
  }
  return (await res.json()) as T;
}

/** Query of GET /api/v1/works (docs/API.md), as the storefront uses it. */
export interface WorksQuery {
  sort?: 'newest' | 'bestselling' | 'price_asc' | 'price_desc' | 'title';
  language?: string[];
  availability?: string[];
  category?: string;
  page?: number;
  pageSize?: number;
  facets?: boolean;
}

export function worksPath(q: WorksQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(q)) {
    if (value == null) continue;
    const text = Array.isArray(value) ? value.join(',') : String(value);
    if (text) params.set(key, text);
  }
  const query = params.toString();
  return query ? `v1/works?${query}` : 'v1/works';
}

export const getCategories = () => apiGet<{ categories: CategoryNode[] }>('v1/categories').then((r) => r.categories);
export const getWorks = (q: WorksQuery) => apiGet<WorkList>(worksPath(q));

/**
 * Categories for the header, menu and footer. Navigation is secondary, so when the API fails this logs and returns
 * none rather than failing the page. Memoized per request: the layout and the page share one call.
 */
export const getNavCategories = cache(() =>
  getCategories()
    .then(browsableCategories)
    .catch((error: unknown) => {
      console.error('Could not load categories for navigation', error);
      return [] as CategoryNode[];
    }),
);
