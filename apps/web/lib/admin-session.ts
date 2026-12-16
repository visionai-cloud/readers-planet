import { cookies } from 'next/headers';
import { cache } from 'react';
import type { StaffMember, StaffRoute } from './admin-auth';
import { fetchStaff, staffGet } from './staff-api';

export type { StaffMember };

/**
 * Who is signed in, for an admin page: asked of the API with this request's cookies, memoized per request (a layout and
 * its page share one answer). Each page checks for itself; the proxy (proxy.ts) redirects before it and renews cookies.
 */
export const currentStaff = cache(async (): Promise<{ route: StaffRoute; staff: StaffMember | null }> => {
  const { route, staff } = await fetchStaff((await cookies()).toString());
  return { route, staff };
});

/** GET from the admin API as the signed-in staff member (the page's own request cookies). */
export const adminGet = async <T>(path: string): Promise<T> => staffGet<T>(path, (await cookies()).toString());
