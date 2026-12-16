import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { decodeStaffHeader, STAFF_HEADER, staffRoute, type StaffMember, type StaffRoute } from './admin-auth';
import { apiUrl } from './api-url';

export type { StaffMember };

/**
 * Who is signed in, asked of the API (GET /api/v1/admin/me) with this request's cookies, and where the page should go.
 * Never cached across requests: it is per person and per moment.
 * Memoized per request: a layout and its page share one answer.
 */
export const currentStaff = cache(async (): Promise<{ route: StaffRoute; staff: StaffMember | null }> => {
  const cookie = (await cookies()).toString();
  try {
    const res = await fetch(apiUrl('v1/admin/me', { server: true }), {
      headers: { cookie, accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await res.json().catch(() => null)) as (StaffMember & { error?: { code?: string } }) | null;
    const route = staffRoute(res.status, body?.error?.code ?? null);
    return { route, staff: route.kind === 'staff' ? body : null };
  } catch {
    return { route: { kind: 'unavailable' }, staff: null };
  }
});

/**
 * The gate's answer for this admin page: handed over by the proxy (proxy.ts) in a request header, or, if the proxy
 * didn't run for this path, asked of the API here.
 */
export async function staffForPage(): Promise<{ route: StaffRoute; staff: StaffMember | null }> {
  const fromProxy = decodeStaffHeader((await headers()).get(STAFF_HEADER));
  if (fromProxy) return { route: fromProxy.route, staff: fromProxy.staff ?? null };
  return currentStaff();
}
