/**
 * Where to call the API. Server components call it over the internal network (http://api:4000 in
 * Docker); the browser calls same-origin /api so the session cookie stays first-party.
 */
export function apiUrl(
  path: string,
  {
    server = typeof window === 'undefined',
    internalBase = process.env.API_INTERNAL_URL ?? 'http://localhost:4000',
  } = {},
): string {
  const rel = '/api/' + path.replace(/^\/+/, '');
  return server ? internalBase.replace(/\/+$/, '') + rel : rel;
}
