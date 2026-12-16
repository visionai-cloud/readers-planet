import { NextResponse, type NextRequest } from 'next/server';
import { adminGate } from './lib/admin-auth';
import { fetchStaff } from './lib/staff-api';

/** Pages people use to get in: the proxy renews their cookie but never redirects them. */
const ENTRY = /^\/admin\/(?:sign-in|two-factor)\/?$/;

/**
 * The admin's gate, on every /admin request, including those Next.js makes for in-app navigation (a layout doesn't
 * re-run then). It asks the API who is signed in, and:
 * - sends people to sign-in or set-up with ?next=, so they come back to the page they asked for;
 * - passes the API's renewed session cookie on to the browser (Better Auth renews a session in use hourly).
 * Each page also checks for itself (lib/admin-session.ts), and the API's own guard is the security boundary; this
 * decides which page a person sees. Link prefetches skip the check: the page's own check covers them.
 */
export async function proxy(request: NextRequest) {
  if (request.headers.has('next-router-prefetch')) return NextResponse.next();

  const { route, setCookies } = await fetchStaff(request.headers.get('cookie') ?? '');
  const path = request.nextUrl.pathname;
  const decision = ENTRY.test(path) ? { kind: 'continue' as const } : adminGate(route, path + request.nextUrl.search);
  const response =
    decision.kind === 'redirect' ? NextResponse.redirect(new URL(decision.to, request.url)) : NextResponse.next();
  for (const cookie of setCookies) response.headers.append('set-cookie', cookie);
  return response;
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
