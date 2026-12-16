import { staffRoute, type StaffMember, type StaffRoute } from './admin-auth';
import { apiErrorOf } from './api-error';
import { apiUrl } from './api-url';

export interface StaffCheck {
  route: StaffRoute;
  staff: StaffMember | null;
  /** The API's Set-Cookie headers: a session renewed by this check (the proxy passes them to the browser). */
  setCookies: string[];
}

/**
 * Asks the API's gate (GET /api/v1/admin/me) who these cookies belong to, never cached. One call for the proxy and the
 * pages, so they can't disagree. An API that doesn't answer is "unavailable", not "signed out".
 */
export async function fetchStaff(cookie: string): Promise<StaffCheck> {
  try {
    const res = await fetch(apiUrl('v1/admin/me', { server: true }), {
      headers: { cookie, accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await res.json().catch(() => null)) as (StaffMember & { error?: { code?: string } }) | null;
    const route = staffRoute(res.status, body?.error?.code ?? null);
    return { route, staff: route.kind === 'staff' ? body : null, setCookies: res.headers.getSetCookie() };
  } catch {
    return { route: { kind: 'unavailable' }, staff: null, setCookies: [] };
  }
}

/**
 * GET from the admin API with the staff member's cookies, for an admin page; never cached (staff see their own
 * changes at once). A non-2xx answer throws an ApiError.
 */
export async function staffGet<T>(path: string, cookie: string, fetchImpl: typeof fetch = fetch): Promise<T> {
  const res = await fetchImpl(apiUrl(path, { server: true }), {
    headers: { cookie, accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw await apiErrorOf(res);
  return (await res.json()) as T;
}
