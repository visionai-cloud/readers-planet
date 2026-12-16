import { authErrorMessage } from './admin-auth';

export type AuthResult<T> = { ok: true; data: T } | { ok: false; message: string };

/**
 * POST to Better Auth (same site, /api/auth/*): the session cookie is set and sent by the browser. Errors come back as
 * plain words for the form.
 */
export async function authPost<T = unknown>(path: string, body: object = {}): Promise<AuthResult<T>> {
  try {
    const res = await fetch(`/api/auth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { code?: string }) | null;
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, message: authErrorMessage(res.status, data?.code ?? null) };
  } catch {
    return { ok: false, message: 'The admin can’t be reached. Check your connection and try again.' };
  }
}
