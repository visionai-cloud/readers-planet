// Staff sign-in in the admin: where each answer of the API leads, and the words shown for its errors.

export type StaffRoute =
  { kind: 'staff' } | { kind: 'redirect'; to: string } | { kind: 'forbidden' } | { kind: 'unavailable' };

/**
 * Where an admin page goes after asking GET /api/v1/admin/me (the API's gate, docs/API.md): on to the page, to sign-in,
 * to setting up the authenticator app, or a "staff only" page. An unexpected answer means the API is having trouble,
 * which is not the same as being signed out.
 */
export function staffRoute(status: number, code: string | null): StaffRoute {
  if (status === 200) return { kind: 'staff' };
  if (status === 401) return { kind: 'redirect', to: '/admin/sign-in' };
  if (code === 'TWO_FACTOR_REQUIRED') return { kind: 'redirect', to: '/admin/two-factor' };
  if (code === 'SIGN_IN_AGAIN') return { kind: 'redirect', to: '/admin/sign-in?again=1' };
  if (code === 'FORBIDDEN') return { kind: 'forbidden' };
  return { kind: 'unavailable' };
}

/**
 * Where to go after signing in: an admin page from `?next=`, never another site (no open redirect). The address is
 * resolved first (dot segments, encoded dots), so one that merely starts with /admin can't climb out of it.
 */
export function safeNext(next: string | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/admin';
  const base = 'http://admin.invalid';
  const url = new URL(next, base);
  if (url.origin !== base || !/^\/admin(?:\/|$)/.test(url.pathname)) return '/admin';
  return url.pathname + url.search + url.hash;
}

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match. Try again.',
  INVALID_CODE:
    'That code didn’t work. Use the newest code in your authenticator app, and check your phone’s clock is set automatically.',
  INVALID_BACKUP_CODE: 'That backup code didn’t work. Each one works only once.',
  INVALID_TWO_FACTOR_COOKIE: 'This sign-in took too long. Start again with your email and password.',
  INVALID_PASSWORD: 'That password isn’t right. Type it again.',
  TOTP_ALREADY_ENABLED: 'Your authenticator app is already set up. Sign in with a code from it.',
};

/** Plain words for a failed sign-in step, saying what to do next. */
export function authErrorMessage(status: number, code: string | null): string {
  if (status === 429) return 'Too many attempts. Wait a minute, then try again.';
  return (code && MESSAGES[code]) ?? 'Something went wrong. Try again in a moment.';
}

/** The secret in an otpauth:// link, for typing into an app that can't scan. */
export const secretOf = (totpURI: string) => new URL(totpURI).searchParams.get('secret') ?? '';

/** A key in groups of four characters, easier to read out and type. */
export const groupedKey = (secret: string) => secret.match(/.{1,4}/g)?.join(' ') ?? '';

/** An SVG path with one square per dark QR module, `border` modules in from the edge (the quiet zone). */
export function qrPath(modules: boolean[][], border: number): string {
  let path = '';
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x + border} ${y + border}h1v1h-1z`;
    }),
  );
  return path;
}

export type GateDecision = { kind: 'continue' } | { kind: 'redirect'; to: string };

/**
 * What the proxy does with the gate's answer for the admin page at `here` (path and query): send the person to sign-in
 * or set-up with `?next=here`, so they come back to it, or let the page render (staff, or the staff-only and
 * unavailable views, which the layout shows in place).
 */
export function adminGate(route: StaffRoute, here: string): GateDecision {
  if (route.kind !== 'redirect') return { kind: 'continue' };
  const [path, query = ''] = route.to.split('?');
  const params = new URLSearchParams(query);
  params.set('next', here);
  return { kind: 'redirect', to: `${path}?${params}` };
}

export interface StaffMember {
  id: string;
  email: string;
  name: string;
}
