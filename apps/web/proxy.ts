import { NextResponse, type NextRequest } from 'next/server';
import { adminGate, encodeStaffHeader, STAFF_HEADER, staffRoute, type StaffRoute } from './lib/admin-auth';
import { apiUrl } from './lib/api-url';

/**
 * The admin's gate, on every request for a protected admin page, including the requests Next.js makes for in-app
 * navigation (a layout check alone doesn't re-run then). It asks the API who is signed in, and:
 * - sends people to sign-in or set-up with ?next=, so they come back to the page they asked for;
 * - passes the API's renewed session cookie on to the browser (Better Auth renews a session in use hourly);
 * - hands the answer to the page in a request header, so the page doesn't ask again.
 * The API's own guard is the security boundary; this decides which page a person sees.
 */
export async function proxy(request: NextRequest) {
  let res: Response | null = null;
  try {
    res = await fetch(apiUrl('v1/admin/me', { server: true }), {
      headers: { cookie: request.headers.get('cookie') ?? '', accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // The API didn't answer: the page shows "the admin can't be reached".
  }
  const body = res ? ((await res.json().catch(() => null)) as { error?: { code?: string } } | null) : null;
  const route: StaffRoute = res ? staffRoute(res.status, body?.error?.code ?? null) : { kind: 'unavailable' };

  const here = request.nextUrl.pathname + request.nextUrl.search;
  const decision = adminGate(route, here);
  let response: NextResponse;
  if (decision.kind === 'redirect') {
    response = NextResponse.redirect(new URL(decision.to, request.url));
  } else {
    const headers = new Headers(request.headers);
    // Only the proxy sets this; one sent by the browser is replaced.
    headers.set(STAFF_HEADER, encodeStaffHeader({ route, staff: route.kind === 'staff' ? (body as never) : null }));
    response = NextResponse.next({ request: { headers } });
  }
  for (const cookie of res?.headers.getSetCookie() ?? []) response.headers.append('set-cookie', cookie);
  return response;
}

// Protected admin pages: everything under /admin except sign-in and authenticator set-up, which check for themselves.
export const config = { matcher: ['/admin', '/admin/((?!sign-in|two-factor).*)'] };
