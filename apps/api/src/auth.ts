import type { PrismaClient } from '@rp/db';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins';
import { MIN_PASSWORD_LENGTH } from './staff';

export interface AuthSettings {
  /** BETTER_AUTH_SECRET: signs and encrypts sessions and two-factor data. */
  secret: string;
  /** SITE_URL: the public origin. The API is served under it, so it is also the only trusted origin. */
  siteUrl: string;
  /** Secure cookies (HTTPS only). On in production. */
  secureCookies: boolean;
}

/** Header the API sets to the client's address (Fastify's request.ip), replacing anything the client sent. */
export const CLIENT_IP_HEADER = 'x-rp-client-ip';

/**
 * Refuses sign-in to any account whose role isn't `role`: staff can't use the customer sign-in (which has no
 * authenticator step), and customers can't use the staff one. The answer is the same as for a wrong password, so it
 * doesn't tell anyone which addresses belong to staff.
 */
export function onlyRole(db: PrismaClient, role: 'ADMIN' | 'CUSTOMER') {
  return createAuthMiddleware(async (ctx) => {
    if (ctx.path !== '/sign-in/email') return;
    const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
    const user = email ? await db.user.findUnique({ where: { email }, select: { role: true } }) : null;
    if (user && user.role !== role) {
      throw new APIError('UNAUTHORIZED', { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' });
    }
  });
}

/** The endpoints that make a session by checking an authenticator or backup code (at sign-in, or finishing set-up). */
const CODE_CHECKED = new Set(['/two-factor/verify-totp', '/two-factor/verify-backup-code']);

/**
 * Better Auth, for staff: email and password, then a code from an authenticator app (TOTP). There is no public
 * sign-up; staff accounts come from `pnpm --filter @rp/api create-staff` (staff.ts). Admin routes also require the
 * app to be set up, and the session to have passed it (routes/admin.ts): Better Auth has no "required" switch.
 */
export function createAuth(db: PrismaClient, { secret, siteUrl, secureCookies }: AuthSettings) {
  return betterAuth({
    appName: 'Readers Planet',
    baseURL: siteUrl,
    basePath: '/api/auth',
    secret,
    trustedOrigins: [siteUrl],
    database: prismaAdapter(db, { provider: 'postgresql' }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: 128,
    },
    // Our own User.role (CUSTOMER | ADMIN), read on every session and never settable through the API.
    user: { additionalFields: { role: { type: 'string', required: false, input: false } } },
    // A working day for staff, renewed while they work. Each session records whether it passed the authenticator step.
    session: {
      expiresIn: 12 * 60 * 60,
      updateAge: 60 * 60,
      additionalFields: { twoFactorVerified: { type: 'boolean', required: false, input: false, defaultValue: false } },
    },
    hooks: { before: onlyRole(db, 'ADMIN') },
    databaseHooks: {
      session: {
        create: {
          // Only sessions made by checking a code count as verified. Sign-in with the password alone (before the app is
          // set up, or with a "trusted device" cookie) makes an unverified one, which admin routes refuse.
          before: async (session, ctx) => ({
            data: { ...session, twoFactorVerified: ctx != null && CODE_CHECKED.has(ctx.path) },
          }),
        },
      },
    },
    // In the database, so a restart or deploy doesn't reset the counts. Per client address (CLIENT_IP_HEADER).
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/two-factor/*': { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: 'rp',
      useSecureCookies: secureCookies,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      // Ids come from Prisma (uuid v7), like every other table.
      database: { generateId: false },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    telemetry: { enabled: false },
    plugins: [twoFactor({ issuer: 'Readers Planet' })],
  });
}

export type Auth = ReturnType<typeof createAuth>;
