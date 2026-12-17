import type { PrintJobInput } from '@rp/shared/print';

export type SendJobResult =
  { ok: true; number: number; token: string } | { ok: false; message: string; errors: Record<string, string> };

const UNREACHABLE = 'The shop can’t be reached. Check your connection and try again.';

/** Sends a print job's details (files follow, one request each). A failure says what to fix, or to try again. */
export async function sendPrintJob(input: PrintJobInput, fetchImpl: typeof fetch = fetch): Promise<SendJobResult> {
  try {
    const res = await fetchImpl('/api/v1/print/jobs', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(input),
    });
    const body = (await res.json().catch(() => null)) as {
      number?: number;
      token?: string;
      error?: { message?: string; issues?: { path: string; message: string }[] };
    } | null;
    if (res.ok && body?.number && body.token) return { ok: true, number: body.number, token: body.token };
    const error = body?.error;
    if (res.status === 400 && error?.issues?.length) {
      const errors: Record<string, string> = {};
      for (const issue of error.issues) errors[issue.path.replace(/^body\./, '').split('.')[0]!] ??= issue.message;
      return { ok: false, message: 'Check the highlighted fields.', errors };
    }
    return {
      ok: false,
      message:
        res.status < 500 && error?.message ? error.message : 'Something went wrong on our side. Try again in a moment.',
      errors: {},
    };
  } catch {
    return { ok: false, message: UNREACHABLE, errors: {} };
  }
}

/** Sends one of the job's files as it is: the inside pages (PDF) or the cover (PDF, JPEG or PNG). */
export async function sendPrintFile(
  number: number,
  token: string,
  kind: 'interior' | 'cover',
  file: Blob,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const type = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)
    ? file.type
    : 'application/octet-stream';
  try {
    const res = await fetchImpl(`/api/v1/print/jobs/${number}/files/${kind}?${new URLSearchParams({ token })}`, {
      method: 'POST',
      headers: { 'content-type': type, accept: 'application/json' },
      body: file,
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return {
      ok: false,
      message:
        res.status < 500 && body?.error?.message
          ? body.error.message
          : 'The file couldn’t be sent. Try again in a moment.',
    };
  } catch {
    return { ok: false, message: UNREACHABLE };
  }
}
