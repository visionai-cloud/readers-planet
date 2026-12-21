import type { AccountProfile } from '@rp/shared/account';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { apiErrorOf } from './api-error';
import { apiUrl } from './api-url';
import { signInHref } from './routes';

// Account pages, on the server: the API is asked with this request's cookies, never cached. Nobody signed in goes to
// sign-in, coming back to the page afterwards.

async function accountFetch(path: string) {
  return fetch(apiUrl(`v1/account${path}`, { server: true }), {
    headers: { cookie: (await cookies()).toString(), accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  });
}

/** GET from the customer's account for page `here`; signed out, to sign-in and back. Other failures throw. */
export async function accountGet<T>(path: string, here: string): Promise<T> {
  const res = await accountFetch(path);
  if (res.status === 401) redirect(signInHref(here));
  if (!res.ok) throw await apiErrorOf(res);
  return (await res.json()) as T;
}

/** Who is signed in (null for nobody), once per request: the account layout and its pages share one request. */
export const currentCustomer = cache(async (): Promise<AccountProfile | null> => {
  const res = await accountFetch('');
  if (res.status === 401) return null;
  if (!res.ok) throw await apiErrorOf(res);
  return (await res.json()) as AccountProfile;
});

/** The signed-in customer for account page `here` (shared with the layout); signed out, to sign-in and back. */
export async function customerFor(here: string): Promise<AccountProfile> {
  const customer = await currentCustomer();
  if (!customer) redirect(signInHref(here));
  return customer;
}
