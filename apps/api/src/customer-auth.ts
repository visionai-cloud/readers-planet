import type { PrismaClient } from '@rp/db';
import { CUSTOMER_PASSWORD_MAX, CUSTOMER_PASSWORD_MIN } from '@rp/shared/account';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { CLIENT_IP_HEADER, onlyRole, type AuthSettings } from './auth';
import { passwordResetEmail, type Mailer } from './email';

/** Where customers' sign-in endpoints live; staff keep /api/auth. */
export const CUSTOMER_AUTH_PATH = '/api/account/auth';

/**
 * Better Auth, for customers: anyone can create an account with an email address and password, and stays signed in
 * for 30 days. Separate from the staff instance (auth.ts): its own cookie and endpoints, no authenticator step, open
 * sign-up. A forgotten password is reset by email, when a mailer is configured; without one, Better Auth answers that
 * resets are off and the store offers WhatsApp help instead.
 */
export function createCustomerAuth(
  db: PrismaClient,
  { secret, siteUrl, secureCookies }: AuthSettings,
  mailer?: Mailer,
) {
  return betterAuth({
    appName: 'Readers Planet',
    baseURL: siteUrl,
    basePath: CUSTOMER_AUTH_PATH,
    secret,
    trustedOrigins: [siteUrl],
    database: prismaAdapter(db, { provider: 'postgresql' }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: CUSTOMER_PASSWORD_MIN,
      maxPasswordLength: CUSTOMER_PASSWORD_MAX,
      resetPasswordTokenExpiresIn: 60 * 60,
      // A reset signs every browser out: whoever knew the old password loses access.
      revokeSessionsOnPasswordReset: true,
      ...(mailer
        ? {
            sendResetPassword: async ({
              user,
              url,
            }: {
              user: { id: string; email: string; name: string };
              url: string;
            }) => {
              // Staff reset theirs another way (create-staff): no link by email that skips the authenticator.
              const { role } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { role: true } });
              if (role === 'CUSTOMER') await mailer.send(passwordResetEmail(user.email, user.name, url));
            },
          }
        : {}),
    },
    user: { additionalFields: { role: { type: 'string', required: false, input: false } } },
    session: { expiresIn: 30 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    hooks: { before: onlyRole(db, 'CUSTOMER') },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60 * 60, max: 10 },
        '/request-password-reset': { window: 60 * 60, max: 5 },
        '/reset-password': { window: 60, max: 5 },
        '/change-password': { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: 'rp-account',
      useSecureCookies: secureCookies,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      database: { generateId: false },
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    },
    telemetry: { enabled: false },
  });
}

export type CustomerAuth = ReturnType<typeof createCustomerAuth>;
