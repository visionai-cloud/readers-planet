import { z } from 'zod';
import { outboxMailer, resendMailer, type Mailer } from './email';
import type { AuthSettings } from './auth';
import { supabaseCoverStore, type CoverStore } from './catalog/covers';
import { supabasePrintFileStore, supabaseReceiptStore, type PrintFileStore, type ReceiptStore } from './storage';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Supabase session pooler (port 5432) in staging/production; see .env.example. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Connections this process may hold. The Supabase instance allows 60 in total, shared with migrations and tools. */
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  /** Signs and encrypts sessions and two-factor data (Better Auth). At least 32 characters: `openssl rand -base64 32`. */
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  /** The site's public origin; the API is served under it at /api, so it is also the only trusted origin. */
  SITE_URL: z
    .url({ protocol: /^https?$/ })
    .transform((u) => u.replace(/\/+$/, ''))
    .optional(),
  /**
   * Which proxies to believe about the client's address (Fastify trustProxy): `false`, `true`, or addresses and
   * ranges such as `loopback, uniquelocal` for Caddy on the Docker network. Rate limits key on that address.
   */
  TRUST_PROXY: z
    .string()
    .trim()
    .transform((v) => (v === 'true' ? true : v === 'false' || v === '' ? false : v))
    .default(false),
  /** Supabase project URL and service-role key, for uploading covers to Storage. Server only; set both or neither. */
  // Compose passes an unset variable as an empty string: the same as not set.
  SUPABASE_URL: z.preprocess((v) => v || undefined, z.url({ protocol: /^https?$/ }).optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess((v) => v || undefined, z.string().min(20).optional()),
  /** Error tracking (Sentry project DSN). Unset: errors are only logged. */
  SENTRY_DSN: z.preprocess((v) => v || undefined, z.url({ protocol: /^https$/ }).optional()),
  /** Which stack the errors come from (`production`, `staging`); NODE_ENV when unset. */
  SENTRY_ENVIRONMENT: z.preprocess((v) => v || undefined, z.string().trim().min(1).max(64).optional()),
  /** Customer email (password resets) through Resend: its API key and a verified sender. Set both or neither. */
  RESEND_API_KEY: z.preprocess((v) => v || undefined, z.string().min(10).optional()),
  /** Like `Readers Planet <hello@readersplanet.pk>`, on a domain verified in Resend. */
  EMAIL_FROM: z.preprocess((v) => v || undefined, z.string().trim().min(3).max(200).optional()),
  /** Resend's API address: its own unless end-to-end tests point it at a stand-in. */
  RESEND_API_URL: z.preprocess((v) => v || undefined, z.url({ protocol: /^https?$/ }).optional()),
  /** Development and tests only: write customer email to this file (one JSON line each) instead of sending it. */
  EMAIL_OUTBOX: z.preprocess((v) => v || undefined, z.string().min(1).optional()),
});

/** Where errors are filed in Sentry: SENTRY_ENVIRONMENT, else NODE_ENV. */
const sentryEnvironment = (env: { NODE_ENV: string; SENTRY_ENVIRONMENT?: string }) =>
  env.SENTRY_ENVIRONMENT ?? env.NODE_ENV;

/** Development and tests only: production must set its own (checked below). */
export const LOCAL_AUTH_SECRET = 'readers-planet-local-development-secret-only';

const Config = Env.superRefine((env, ctx) => {
  if (Boolean(env.SUPABASE_URL) !== Boolean(env.SUPABASE_SERVICE_ROLE_KEY)) {
    ctx.addIssue({ code: 'custom', path: ['SUPABASE_SERVICE_ROLE_KEY'], message: 'set with SUPABASE_URL, or neither' });
  }
  if (Boolean(env.RESEND_API_KEY) !== Boolean(env.EMAIL_FROM)) {
    ctx.addIssue({ code: 'custom', path: ['EMAIL_FROM'], message: 'set with RESEND_API_KEY, or neither' });
  }
  if (env.NODE_ENV !== 'production') return;
  if (env.EMAIL_OUTBOX) ctx.addIssue({ code: 'custom', path: ['EMAIL_OUTBOX'], message: 'not in production' });
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET === LOCAL_AUTH_SECRET)
    ctx.addIssue({ code: 'custom', path: ['BETTER_AUTH_SECRET'], message: 'required in production' });
  if (!env.SITE_URL) ctx.addIssue({ code: 'custom', path: ['SITE_URL'], message: 'required in production' });
}).transform((env) => ({
  ...env,
  BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET ?? LOCAL_AUTH_SECRET,
  SITE_URL: env.SITE_URL ?? 'http://localhost:3000',
  SENTRY_ENVIRONMENT: sentryEnvironment(env),
}));

export type Config = z.infer<typeof Config>;

/** Validates the environment once at startup. Errors name the variables but never echo their values. */
function parseEnv<S extends z.ZodType>(schema: S, env: Record<string, string | undefined>): z.infer<S> {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment:\n  ${problems.join('\n  ')}`);
}

export const loadConfig = (env: Record<string, string | undefined>): Config => parseEnv(Config, env);

/** Sign-in settings for buildApp. Cookies are Secure when the site is served over https, whatever NODE_ENV says. */
export const authSettings = (config: Config): AuthSettings => ({
  secret: config.BETTER_AUTH_SECRET,
  siteUrl: config.SITE_URL,
  secureCookies: new URL(config.SITE_URL).protocol === 'https:',
});

/** The worker needs only the database; it has no sign-in, site or storage settings to check. */
const WorkerConfig = Env.pick({
  NODE_ENV: true,
  LOG_LEVEL: true,
  DATABASE_URL: true,
  SENTRY_DSN: true,
  SENTRY_ENVIRONMENT: true,
})
  .extend({
    /** Connections the worker's Prisma client may hold (pg-boss holds two more). */
    DB_POOL_MAX: z.coerce.number().int().min(1).max(10).default(3),
  })
  .transform((env) => ({ ...env, SENTRY_ENVIRONMENT: sentryEnvironment(env) }));

export type WorkerConfig = z.infer<typeof WorkerConfig>;

export const loadWorkerConfig = (env: Record<string, string | undefined>): WorkerConfig => parseEnv(WorkerConfig, env);

/** Cover storage for buildApp: Supabase Storage when configured, else none (uploads answer 503). */
export const coverStore = (config: Config): CoverStore | undefined =>
  config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY
    ? supabaseCoverStore({ url: config.SUPABASE_URL, serviceKey: config.SUPABASE_SERVICE_ROLE_KEY })
    : undefined;

/** Receipt storage for buildApp: the private `receipts` bucket when Supabase is configured, else none (503). */
export const receiptStore = (config: Config): ReceiptStore | undefined =>
  config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY
    ? supabaseReceiptStore({ url: config.SUPABASE_URL, serviceKey: config.SUPABASE_SERVICE_ROLE_KEY })
    : undefined;

/** Print file storage for buildApp: the private `print-files` bucket when Supabase is configured, else none (503). */
export const printFileStore = (config: Config): PrintFileStore | undefined =>
  config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY
    ? supabasePrintFileStore({ url: config.SUPABASE_URL, serviceKey: config.SUPABASE_SERVICE_ROLE_KEY })
    : undefined;

/** Customer email for buildApp: Resend when configured, else the local outbox file, else none (resets are off). */
export const mailer = (config: Config): Mailer | undefined =>
  config.RESEND_API_KEY && config.EMAIL_FROM
    ? resendMailer(config.RESEND_API_KEY, config.EMAIL_FROM, fetch, config.RESEND_API_URL)
    : config.EMAIL_OUTBOX
      ? outboxMailer(config.EMAIL_OUTBOX)
      : undefined;
