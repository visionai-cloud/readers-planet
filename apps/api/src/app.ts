import type { PrismaClient } from '@rp/db';
import Fastify, { type FastifyInstance } from 'fastify';
import type { ZodType } from 'zod';
import { createAuth, type AuthSettings } from './auth';
import { errorHandler, notFoundHandler } from './errors';
import { categoryCache, type CategoryCache } from './catalog/categories';
import type { CoverStore } from './catalog/covers';
import { adminRoutes, staffGuard } from './routes/admin';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { healthRoutes } from './routes/health';

export interface AppDeps {
  db: PrismaClient;
  logLevel?: string;
  version?: string;
  /** Sign-in settings: authSettings(config) in config.ts. Required, so no entry point can run on a default secret. */
  auth: AuthSettings;
  /** Proxies to believe about the client address (config: TRUST_PROXY). */
  trustProxy?: boolean | string;
  /** Where cover images go (config: coverStore). Without one, uploads answer 503. */
  covers?: CoverStore;
}

/** Builds the API without starting it, so tests can call it with app.inject(). */
export function buildApp({
  db,
  logLevel = 'info',
  version = 'dev',
  auth: authSettings,
  trustProxy = false,
  covers,
}: AppDeps): FastifyInstance {
  const app = Fastify({
    trustProxy,
    logger: { level: logLevel, redact: ['req.headers.authorization', 'req.headers.cookie'] },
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
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);

  app.register(healthRoutes, { prefix: '/api', db, version });
  // One category cache per app: catalog routes read it, and admin routes call app.categoryCache.invalidate() after
  // edits. (One API process per environment, so an in-process cache is enough.)
  const categories = categoryCache(db);
  app.decorate('categoryCache', categories);
  app.register(catalogRoutes, { prefix: '/api/v1', db, categories });

  const auth = createAuth(db, authSettings);
  app.register(authRoutes, { prefix: '/api', auth, siteUrl: authSettings.siteUrl });
  app.decorate('requireStaff', staffGuard(auth, authSettings.siteUrl));
  app.register(adminRoutes, { prefix: '/api/v1/admin', db, covers });
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    categoryCache: CategoryCache;
  }
}
