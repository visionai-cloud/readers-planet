import type { PrismaClient } from '@rp/db';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { ZodType } from 'zod';
import { createAuth, type AuthSettings } from './auth';
import { createCustomerAuth } from './customer-auth';
import type { Mailer } from './email';
import { errorHandler, notFoundHandler, type ReportError } from './errors';
import { redactSecrets } from '@rp/shared/telemetry';
import { categoryCache, type CategoryCache } from './catalog/categories';
import type { CoverStore } from './catalog/covers';
import type { PrintFileStore, ReceiptStore } from './storage';
import { accountRoutes, customerGuard, customerSession, sessionRoutes } from './routes/account';
import { adminRoutes, staffGuard } from './routes/admin';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { checkoutRoutes } from './routes/checkout';
import { contentRoutes } from './routes/content';
import { healthRoutes } from './routes/health';
import { printRoutes } from './routes/print';

export interface AppDeps {
  db: PrismaClient;
  logLevel?: string;
  version?: string;
  /** Sign-in settings: authSettings(config) in config.ts. Required, so no entry point can run on a default secret. */
  auth: AuthSettings;
  /** Proxies to believe about the client address (config: TRUST_PROXY). */
  trustProxy?: boolean | string;
  /** Where logs go (tests read them); standard output by default. */
  logStream?: NodeJS.WritableStream;
  /** Where cover images go (config: coverStore). Without one, uploads answer 503. */
  covers?: CoverStore;
  /** Where bank-transfer receipts go (config: receiptStore). Without one, receipts answer 503. */
  receipts?: ReceiptStore;
  /** Where customers' print files go (config: printFileStore). Without one, uploads answer 503. */
  printFiles?: PrintFileStore;
  /** Sends server errors on (Sentry, when configured: see sentry.ts). */
  reportError?: ReportError;
  /** Sends email to customers (config: mailer). Without one, password resets are off. */
  mailer?: Mailer;
}

/** Builds the API without starting it, so tests can call it with app.inject(). */
export function buildApp({
  db,
  logLevel = 'info',
  version = 'dev',
  auth: authSettings,
  trustProxy = false,
  covers,
  receipts,
  printFiles,
  logStream,
  reportError,
  mailer,
}: AppDeps): FastifyInstance {
  const app = Fastify({
    trustProxy,
    logger: {
      level: logLevel,
      ...(logStream ? { stream: logStream } : {}),
      redact: ['req.headers.authorization', 'req.headers.cookie'],
      // Order links carry a secret in the query string: logged URLs leave it out.
      serializers: {
        req: (req: { method: string; url: string; ip?: string }) => ({
          method: req.method,
          url: redactSecrets(req.url),
          remoteAddress: req.ip,
        }),
      },
    },
    bodyLimit: 1_048_576,
  });

  // Route schemas are Zod schemas: requests are parsed with them, and failures become 400s (see errors.ts).
  app.setValidatorCompiler(({ schema }) => (data) => {
    const result = (schema as ZodType).safeParse(data);
    return result.success
      ? { value: result.data }
      : { error: Object.assign(new Error('validation'), { cause: result.error }) };
  });
  app.setSerializerCompiler(() => (data) => JSON.stringify(data));
  app.setErrorHandler<FastifyError>((error, request, reply) => errorHandler(error, request, reply, reportError));
  app.setNotFoundHandler(notFoundHandler);

  app.register(healthRoutes, { prefix: '/api', db, version });
  // One category cache per app: catalog routes read it, and admin routes call app.categoryCache.invalidate() after
  // edits. (One API process per environment, so an in-process cache is enough.)
  const categories = categoryCache(db);
  app.decorate('categoryCache', categories);
  app.register(catalogRoutes, { prefix: '/api/v1', db, categories });
  const customerAuth = createCustomerAuth(db, authSettings, mailer, (error) => {
    app.log.error({ err: error }, 'password reset email not sent');
    reportError?.(error instanceof Error ? error : new Error(String(error)), {
      method: 'POST',
      route: '/api/account/auth/request-password-reset',
    });
  });
  app.register(checkoutRoutes, {
    prefix: '/api/v1',
    db,
    categories,
    secret: authSettings.secret,
    receipts,
    customer: customerSession(customerAuth),
  });
  app.register(contentRoutes, { prefix: '/api/v1', db });
  app.register(printRoutes, {
    prefix: '/api/v1',
    db,
    secret: authSettings.secret,
    files: printFiles,
    customer: customerSession(customerAuth),
  });

  const auth = createAuth(db, authSettings);
  app.register(authRoutes, { prefix: '/api', auth, siteUrl: authSettings.siteUrl, path: '/auth/*' });
  app.register(authRoutes, {
    prefix: '/api',
    auth: customerAuth,
    siteUrl: authSettings.siteUrl,
    path: '/account/auth/*',
  });
  app.decorate('requireCustomer', customerGuard(customerAuth, authSettings.siteUrl));
  app.register(sessionRoutes, { prefix: '/api/v1', db, categories, whoIs: customerSession(customerAuth) });
  app.register(accountRoutes, { prefix: '/api/v1/account', db, categories, secret: authSettings.secret });
  app.decorate('requireStaff', staffGuard(auth, authSettings.siteUrl));
  app.register(adminRoutes, { prefix: '/api/v1/admin', db, covers, receipts, printFiles });
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    categoryCache: CategoryCache;
  }
}
