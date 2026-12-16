/**
 * A non-2xx answer from the API, with its error code (docs/API.md: `{ error: { code, message } }`). A 301 `MOVED`
 * (a renamed book) carries the new slug.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly slug?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The API's error body (docs/API.md), as an ApiError. A body that isn't JSON (a proxy's error page) still gives one. */
export async function apiErrorOf(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as {
    error?: { code?: string; message?: string; slug?: string };
  } | null;
  return new ApiError(
    res.status,
    body?.error?.code ?? `HTTP_${res.status}`,
    body?.error?.message ?? res.statusText,
    body?.error?.slug,
  );
}
