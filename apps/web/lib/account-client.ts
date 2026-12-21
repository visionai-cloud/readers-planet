import { fieldErrors } from './admin-books';

// The browser's side of customer accounts: sign-in through Better Auth (/api/account/auth/*) and the account API
// (/api/v1/account/*). Failures come back in plain words for the form.

export type AccountResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; errors: Record<string, string>; code?: string; status?: number };

const UNREACHABLE = 'The shop can’t be reached. Check your connection and try again.';

/** Better Auth's error codes, said for customers. */
const AUTH_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match. Check both, or reset your password.',
  USER_ALREADY_EXISTS: 'An account already uses this email. Sign in instead, or reset your password.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'An account already uses this email. Sign in instead, or reset your password.',
  INVALID_EMAIL: 'Enter an email address, like name@example.com.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters for your password.',
  PASSWORD_TOO_LONG: 'Use at most 128 characters for your password.',
  INVALID_PASSWORD: 'Your current password isn’t right.',
  INVALID_TOKEN: 'This reset link has expired or was already used. Ask for a new one.',
  RESET_PASSWORD_DISABLED: 'We can’t send reset emails yet. Message us on WhatsApp and we’ll help you back in.',
};

/** What a failed sign-in request means, for the form. */
export function accountAuthMessage(status: number, code: string | null): string {
  if (status === 429) return 'Too many tries. Wait a few minutes, then try again.';
  return (code && AUTH_MESSAGES[code]) ?? 'Something went wrong on our side. Try again in a moment.';
}

/** POST to the customer sign-in (same site): Better Auth sets or clears the session cookie. */
export async function accountAuth<T = unknown>(
  path: string,
  body: object,
  fetchImpl: typeof fetch = fetch,
): Promise<AccountResult<T>> {
  try {
    const res = await fetchImpl(`/api/account/auth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { code?: string; message?: string }) | null;
    if (res.ok) return { ok: true, data: data as T };
    const code = data?.code ?? undefined;
    // The API's sign-up check speaks in the form's own words (the same rules as the form).
    const own = code === 'INVALID_SIGN_UP' && data?.message ? `${data.message}.` : null;
    return {
      ok: false,
      message: own ?? accountAuthMessage(res.status, code ?? null),
      errors: {},
      status: res.status,
      ...(code ? { code } : {}),
    };
  } catch {
    return { ok: false, message: UNREACHABLE, errors: {} };
  }
}

/** A change to the customer's own account (/api/v1/account/…), JSON in. */
export async function accountSend<T = unknown>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: object,
  fetchImpl: typeof fetch = fetch,
): Promise<AccountResult<T>> {
  try {
    const res = await fetchImpl(`/api/v1/account${path ? `/${path}` : ''}`, {
      method,
      headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.status === 204) return { ok: true, data: undefined as T };
    const data = (await res.json().catch(() => null)) as
      (T & { error?: { code?: string; message?: string; issues?: { path: string; message: string }[] } }) | null;
    if (res.ok) return { ok: true, data: data as T };
    const error = data?.error;
    const message =
      res.status === 401
        ? 'You’ve been signed out. Sign in again, then try once more.'
        : res.status >= 500 || !error?.message
          ? 'Something went wrong on our side. Try again in a moment.'
          : res.status === 400 && error.issues?.length
            ? 'Check the highlighted fields.'
            : error.message;
    return {
      ok: false,
      message,
      errors: fieldErrors(error?.issues),
      status: res.status,
      ...(error?.code ? { code: error.code } : {}),
    };
  } catch {
    return { ok: false, message: UNREACHABLE, errors: {} };
  }
}

const HERE = 'https://store.invalid';

/**
 * Where to go after signing in: `next` when it is a page of this store, else the account. The address is resolved as
 * a browser would (which drops tabs and newlines, and reads `\\` as `/`), so `/\t/evil.com` can't lead off the store.
 * The sign-in pages themselves lead to the account.
 */
export function afterSignIn(next: string | null | undefined): string {
  if (!next?.startsWith('/')) return '/account';
  let url: URL;
  try {
    url = new URL(next, HERE);
  } catch {
    return '/account';
  }
  if (url.origin !== HERE) return '/account';
  if (/^\/(sign-in|forgot-password|reset-password)(\/|$)/.test(url.pathname)) return '/account';
  return url.pathname + url.search + url.hash;
}
