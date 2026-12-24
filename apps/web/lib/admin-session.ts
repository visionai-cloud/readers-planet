import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { StaffMember, StaffRoute } from './admin-auth';
import { ApiError } from './api-error';
import { fetchStaff, staffGet } from './staff-api';

export type { StaffMember };

export interface AdminWaiting {
  toConfirm: number;
  toVerify: number;
  awaitingPayment: number;
  toShip: number;
  shipped: number;
  newRequests: number;
  printToCheck: number;
  /** Customers' reviews waiting to be checked. */
  reviewsToCheck: number;
  /** Customers' alerts ready to send. */
  alertsDue: number;
}

/**
 * Who is signed in, for an admin page: asked of the API with this request's cookies, memoized per request (a layout and
 * its page share one answer). Each page checks for itself; the proxy (proxy.ts) redirects before it and renews cookies.
 */
export const currentStaff = cache(async (): Promise<{ route: StaffRoute; staff: StaffMember | null }> => {
  const { route, staff } = await fetchStaff((await cookies()).toString());
  return { route, staff };
});

/** GET from the admin API as the signed-in staff member (the page's own request cookies). */
/** What waits for staff (GET /api/v1/admin/counts), once per request however many parts of the page ask. */
export const getWaitingCounts = cache(() => adminGet<AdminWaiting>('v1/admin/counts'));

export const adminGet = async <T>(path: string): Promise<T> => staffGet<T>(path, (await cookies()).toString());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One record for an admin editor page, by id; the admin's 404 page for a malformed or unknown id. */
export async function adminGetById<T>(path: (id: string) => string, id: string): Promise<T> {
  if (!UUID.test(id)) notFound();
  try {
    return await adminGet<T>(path(id));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
