import type { PrismaClient } from '@rp/db';
import { CUSTOMER_PASSWORD_MAX, CUSTOMER_PASSWORD_MIN, signUpSchema } from '@rp/shared/account';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { countAttempt } from './attempts';
import { CLIENT_IP_HEADER, refuseOtherRole, type AuthSettings } from './auth';
import { passwordResetEmail, type Mailer } from './email';

/** Where customers' sign-in endpoints live; staff keep /api/auth. */
export const CUSTOMER_AUTH_PATH = '/api/account/auth';

/**
 * Better Auth, for customers: anyone can create an account with an email address and password, and stays signed in
 * for 30 days. Separate from the staff instance (auth.ts): its own cookie and endpoints, no authenticator step, open
 * sign-up. A forgotten password is reset by email, when a mailer is configured; without one, Better Auth answers that
 * resets are off and the store offers WhatsApp help instead. `report` hears of a reset email that couldn't be sent.
 */
export function createCustomerAuth(
  db: PrismaClient,
  { secret, siteUrl, secureCookies }: AuthSettings,
  mailer?: Mailer,
  report: (error: unknown) => void = (error) => console.error('Password reset email not sent', error),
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
            // Sent after the answer, never awaited: an address with an account gets the same answer as one without,
            // as fast, whether the email goes, is slow or fails (so the answer reveals no accounts).
            sendResetPassword: async ({
              user,
              url,
            }: {
              user: { id: string; email: string; name: string };
              url: string;
            }) => {
              void (async () => {
                // Staff reset theirs another way (create-staff): no link by email that skips the authenticator.
                const { role } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { role: true } });
                if (role === 'CUSTOMER') await mailer.send(passwordResetEmail(user.email, user.name, url));
              })().catch(report);
            },
          }
        : {}),
    },
    user: { additionalFields: { role: { type: 'string', required: false, input: false } } },
    session: { expiresIn: 30 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // The rules the sign-up form shows (a name, an email address, the password's length), checked here too.
        if (ctx.path === '/sign-up/email') {
          const parsed = signUpSchema.safeParse(ctx.body ?? {});
          if (!parsed.success) {
            throw new APIError('BAD_REQUEST', { code: 'INVALID_SIGN_UP', message: parsed.error.issues[0]!.message });
          }
        }
        await refuseOtherRole(db, 'CUSTOMER', ctx);
      }),
    },
    rateLimit: {
      enabled: true,
      // Counted apart from staff sign-in (the paths are the same under each instance): customers mistyping their
      // passwords on the shop's network, or someone doing it on purpose, never use up staff's tries.
      customStorage: {
        consume: async (key, { window, max }) => {
          const n = await countAttempt(db, `account-auth:${key}`, window * 1000);
          return n <= max ? { allowed: true, retryAfter: null } : { allowed: false, retryAfter: window };
        },
      },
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
