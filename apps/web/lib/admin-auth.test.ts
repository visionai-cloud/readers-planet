import { describe, expect, it } from 'vitest';
import { authErrorMessage, groupedKey, qrPath, safeNext, secretOf, staffRoute } from './admin-auth';

describe('staffRoute', () => {
  it('sends each answer of GET /api/v1/admin/me where it belongs', () => {
    expect(staffRoute(200, null)).toEqual({ kind: 'staff' });
    expect(staffRoute(401, 'UNAUTHENTICATED')).toEqual({ kind: 'redirect', to: '/admin/sign-in' });
    expect(staffRoute(403, 'TWO_FACTOR_REQUIRED')).toEqual({ kind: 'redirect', to: '/admin/two-factor' });
    expect(staffRoute(403, 'SIGN_IN_AGAIN')).toEqual({ kind: 'redirect', to: '/admin/sign-in?again=1' });
    expect(staffRoute(403, 'FORBIDDEN')).toEqual({ kind: 'forbidden' });
  });

  it('treats anything else as the API being unavailable, not as signed out', () => {
    expect(staffRoute(500, null)).toEqual({ kind: 'unavailable' });
    expect(staffRoute(403, 'CROSS_SITE')).toEqual({ kind: 'unavailable' });
  });
});

describe('safeNext', () => {
  it('returns to an admin page after sign-in, and never to another site', () => {
    expect(safeNext('/admin/books?page=2')).toBe('/admin/books?page=2');
    expect(safeNext(undefined)).toBe('/admin');
    for (const bad of [
      'https://evil.example/admin',
      '//evil.example/admin',
      '/books',
      '/admin\\@evil.example',
      '/administer',
    ])
      expect(safeNext(bad), bad).toBe('/admin');
  });
});

describe('authErrorMessage', () => {
  it('says what went wrong and what to do, in plain words', () => {
    expect(authErrorMessage(401, 'INVALID_EMAIL_OR_PASSWORD')).toBe('That email and password don’t match. Try again.');
    expect(authErrorMessage(401, 'INVALID_CODE')).toMatch(/code didn’t work/);
    expect(authErrorMessage(401, 'INVALID_BACKUP_CODE')).toMatch(/backup code didn’t work/);
    expect(authErrorMessage(429, null)).toMatch(/Too many attempts/);
    expect(authErrorMessage(429, 'ACCOUNT_TEMPORARILY_LOCKED')).toMatch(/Too many attempts/);
    expect(authErrorMessage(401, 'INVALID_TWO_FACTOR_COOKIE')).toMatch(/Start again/);
    expect(authErrorMessage(500, null)).toMatch(/Something went wrong/);
  });
});

describe('the authenticator key', () => {
  const uri =
    'otpauth://totp/Readers%20Planet:staff%40example.test?secret=JBSWY3DPEHPK3PXPJBSWY3DP&issuer=Readers%20Planet';

  it('is read from the set-up link and shown in groups of four, for typing in by hand', () => {
    expect(secretOf(uri)).toBe('JBSWY3DPEHPK3PXPJBSWY3DP');
    expect(groupedKey('JBSWY3DPEHPK3PXPJBSWY3DP')).toBe('JBSW Y3DP EHPK 3PXP JBSW Y3DP');
  });
});

describe('qrPath', () => {
  it('draws one square per dark module, offset by the quiet zone', () => {
    expect(
      qrPath(
        [
          [true, false],
          [false, true],
        ],
        4,
      ),
    ).toBe('M4 4h1v1h-1zM5 5h1v1h-1z');
  });
});
