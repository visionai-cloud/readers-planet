import type { BookRequestInput } from '@rp/shared/content';

export type RequestResult = { ok: true } | { ok: false; message: string; errors: Record<string, string> };

/** Sends a request for a book the store doesn't have. A failure says what to fix, or to try again. */
export async function submitBookRequest(
  input: BookRequestInput,
  fetchImpl: typeof fetch = fetch,
): Promise<RequestResult> {
  try {
    const res = await fetchImpl('/api/v1/book-requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string; issues?: { path: string; message: string }[] };
    } | null;
    const error = body?.error;
    if (res.status === 400 && error?.issues?.length) {
      // Each field's own message, next to it.
      const errors: Record<string, string> = {};
      for (const issue of error.issues) errors[issue.path.replace(/^body\./, '').split('.')[0]!] ??= issue.message;
      return { ok: false, message: 'Check the highlighted fields.', errors };
    }
    if (res.status >= 500 || !error?.message) {
      return {
        ok: false,
        message: 'Something went wrong on our side. Your request wasn’t sent. Try again in a moment.',
        errors: {},
      };
    }
    return { ok: false, message: error.message, errors: {} };
  } catch {
    return { ok: false, message: 'The shop can’t be reached. Check your connection and try again.', errors: {} };
  }
}
