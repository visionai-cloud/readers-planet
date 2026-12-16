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

/** Where to go after signing in: an admin page from `?next=`, never another site (no open redirect). */
export function safeNext(next: string | undefined): string {
  if (!next || !/^\/admin(?:[/?#]|$)/.test(next) || next.includes('\\')) return '/admin';
  return next;
}

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match. Try again.',
  INVALID_CODE:
    'That code didn’t work. Use the newest code in your authenticator app, and check your phone’s clock is set automatically.',
  INVALID_BACKUP_CODE: 'That backup code didn’t work. Each one works only once.',
  INVALID_TWO_FACTOR_COOKIE: 'This sign-in took too long. Start again with your email and password.',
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
