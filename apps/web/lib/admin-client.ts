import { fieldErrors } from './admin-books';

export type SendResult<T> = { ok: true; data: T } | { ok: false; message: string; errors: Record<string, string> };

const SIGNED_OUT = 'You’ve been signed out. Sign in again in another tab, then save again.';

/** What went wrong, in words for staff; the API's own message for problems with what they entered. */
function failureMessage(status: number, code: string | undefined, message: string | undefined): string {
  if (status === 401 || code === 'SIGN_IN_AGAIN' || code === 'TWO_FACTOR_REQUIRED') return SIGNED_OUT;
  if (status === 403) return 'Your account can’t make this change.';
  if (status >= 500 || !message) return 'The server couldn’t save this. Try again in a moment.';
  return message;
}

/**
 * A change to the catalog from the admin, in the browser: JSON to the same-site admin API (/api/v1/admin/catalog/…),
 * with the session cookie. Problems come back as a message for the form and messages for the fields they name.
 */
export async function adminSend<T = unknown>(
  method: 'POST' | 'PATCH',
  path: string,
  body: object,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult<T>> {
  try {
    const res = await fetchImpl(`/api/v1/admin/catalog/${path}`, {
      method,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as
      (T & { error?: { code?: string; message?: string; issues?: { path: string; message: string }[] } }) | null;
    if (res.ok) return { ok: true, data: data as T };
    const error = data?.error;
    return {
      ok: false,
      message: failureMessage(res.status, error?.code, error?.message),
      errors: fieldErrors(error?.issues),
    };
  } catch {
    return { ok: false, message: 'The admin can’t be reached. Check your connection and try again.', errors: {} };
  }
}

/** A lookup for the editor (people, publishers), by what staff typed. Empty when it fails: the picker says so. */
export async function adminLookup<T>(
  kind: 'contributors' | 'publishers',
  q: string,
  signal?: AbortSignal,
): Promise<T[] | null> {
  try {
    const res = await fetch(`/api/v1/admin/catalog/${kind}?${new URLSearchParams({ q })}`, {
      headers: { accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    return ((await res.json()) as { items: T[] }).items;
  } catch {
    return null;
  }
}
