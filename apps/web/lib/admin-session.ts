import { cookies } from 'next/headers';
import { cache } from 'react';
import { staffRoute, type StaffRoute } from './admin-auth';
import { apiUrl } from './api-url';

export interface StaffMember {
  id: string;
  email: string;
  name: string;
}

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
