import { describe, expect, it } from 'vitest';
import {
  adminGate,
  authErrorMessage,
  decodeStaffHeader,
  encodeStaffHeader,
  groupedKey,
  qrPath,
  safeNext,
  secretOf,
  staffRoute,
} from './admin-auth';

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

  it('says when the password typed at set-up is wrong, and when the app is set up already', () => {
    expect(authErrorMessage(400, 'INVALID_PASSWORD')).toBe('That password isn’t right. Type it again.');
    expect(authErrorMessage(400, 'TOTP_ALREADY_ENABLED')).toMatch(/already set up/);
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

describe('adminGate', () => {
  it('lets staff through, and returns people to the page they asked for after signing in or setting up', () => {
    expect(adminGate({ kind: 'staff' }, '/admin')).toEqual({ kind: 'continue' });
    expect(adminGate({ kind: 'redirect', to: '/admin/sign-in' }, '/admin/books?page=3')).toEqual({
      kind: 'redirect',
      to: '/admin/sign-in?next=%2Fadmin%2Fbooks%3Fpage%3D3',
    });
    expect(adminGate({ kind: 'redirect', to: '/admin/sign-in?again=1' }, '/admin/books')).toEqual({
      kind: 'redirect',
      to: '/admin/sign-in?again=1&next=%2Fadmin%2Fbooks',
    });
    expect(adminGate({ kind: 'redirect', to: '/admin/two-factor' }, '/admin')).toEqual({
      kind: 'redirect',
      to: '/admin/two-factor?next=%2Fadmin',
    });
  });

  it('shows the staff-only and unavailable pages in place', () => {
    expect(adminGate({ kind: 'forbidden' }, '/admin')).toEqual({ kind: 'continue' });
    expect(adminGate({ kind: 'unavailable' }, '/admin')).toEqual({ kind: 'continue' });
  });
});

describe('the staff header from the proxy', () => {
  it('carries the gate’s answer to the page, Urdu names included (headers allow only Latin-1)', () => {
    const value = encodeStaffHeader({
      route: { kind: 'staff' },
      staff: { id: '1', email: 'a@b.test', name: 'عائشہ خان' },
    });
    expect(value).toMatch(/^[\x20-\x7e]+$/);
    expect(decodeStaffHeader(value)).toEqual({
      route: { kind: 'staff' },
      staff: { id: '1', email: 'a@b.test', name: 'عائشہ خان' },
    });
  });

  it('is ignored when missing or malformed', () => {
    expect(decodeStaffHeader(null)).toBeNull();
    expect(decodeStaffHeader('%7Bnot json')).toBeNull();
    expect(decodeStaffHeader(encodeURIComponent(JSON.stringify({ route: { kind: 'boss' } })))).toBeNull();
  });
});
