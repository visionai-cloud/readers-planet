import { fieldErrors } from './admin-books';

export type SendResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      message: string;
      errors: Record<string, string>;
      code?: string;
      /** Anything else the error says, such as the stock as it is now (STOCK_CHANGED). */
      details?: Record<string, unknown>;
    };

const SIGNED_OUT = 'You’ve been signed out. Sign in again in another tab, then save again.';

/** What went wrong, in words for staff; the API's own message for problems with what they entered. */
function failureMessage(status: number, code: string | undefined, message: string | undefined): string {
  if (status === 401 || code === 'SIGN_IN_AGAIN' || code === 'TWO_FACTOR_REQUIRED') return SIGNED_OUT;
  if (status === 403) return 'Your account can’t make this change.';
  // A server failure stays generic; a known state (cover upload not set up: 503) is said as the API says it.
  if (!message || (status >= 500 && (!code || code === 'INTERNAL' || code.startsWith('HTTP_')))) {
    return 'The server couldn’t save this. Try again in a moment.';
  }
  return message;
}

/** Sends a request to the same-site admin API (/api/v1/admin/…) with the session cookie, and reads the answer. */
async function request<T>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body: { data: BodyInit; type: string } | undefined,
  fetchImpl: typeof fetch,
): Promise<SendResult<T>> {
  try {
    const res = await fetchImpl(`/api/v1/admin/${path}`, {
      method,
      headers: { accept: 'application/json', ...(body ? { 'content-type': body.type } : {}) },
      ...(body ? { body: body.data } : {}),
    });
    const data = (await res.json().catch(() => null)) as
      (T & { error?: { code?: string; message?: string; issues?: { path: string; message: string }[] } }) | null;
    if (res.ok) return { ok: true, data: data as T };
    const { code, message, issues, ...details } = data?.error ?? {};
    return {
      ok: false,
      message: failureMessage(res.status, code, message),
      errors: fieldErrors(issues),
      ...(code ? { code } : {}),
      ...(Object.keys(details).length ? { details } : {}),
    };
  } catch {
    return { ok: false, message: 'The admin can’t be reached. Check your connection and try again.', errors: {} };
  }
}

/**
 * A change to the catalog from the admin, in the browser: JSON (none for DELETE). Problems come back as a message for
 * the form and messages for the fields they name.
 */
export const adminSend = <T = unknown>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: object,
  fetchImpl: typeof fetch = fetch,
) => adminApi<T>(method, `catalog/${path}`, body, fetchImpl);

/** Any change through the admin API (/api/v1/admin/…): orders, delivery zones, settings. JSON in, as for the catalog. */
export const adminApi = <T = unknown>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: object,
  fetchImpl: typeof fetch = fetch,
) => request<T>(method, path, body && { data: JSON.stringify(body), type: 'application/json' }, fetchImpl);

/** A file (a cover image) PUT as it is, with its own content type (bytes of unknown type when it has none). */
export const adminUpload = <T = unknown>(path: string, file: Blob, fetchImpl: typeof fetch = fetch) =>
  request<T>('PUT', `catalog/${path}`, { data: file, type: file.type || 'application/octet-stream' }, fetchImpl);

/** A file added to a list (a sample page), POSTed as it is, like adminUpload. */
export const adminAddFile = <T = unknown>(path: string, file: Blob, fetchImpl: typeof fetch = fetch) =>
  request<T>('POST', `catalog/${path}`, { data: file, type: file.type || 'application/octet-stream' }, fetchImpl);

/** A lookup for the editor (people, publishers), by what staff typed. Empty when it fails: the picker says so. */
export async function adminLookup<T>(
  kind: 'contributors' | 'publishers' | 'suppliers',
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

/** A file added through the admin API (/api/v1/admin/…), POSTed as it is, like adminUpload (a social post's picture). */
export const adminPostFile = <T = unknown>(path: string, file: Blob, fetchImpl: typeof fetch = fetch) =>
  request<T>('POST', path, { data: file, type: file.type || 'application/octet-stream' }, fetchImpl);
