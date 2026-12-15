import type { PrismaClient } from '@rp/db';
import Fastify, { type FastifyInstance } from 'fastify';
import type { ZodType } from 'zod';
import { errorHandler, notFoundHandler } from './errors';
import { categoryCache, type CategoryCache } from './catalog/categories';
import { catalogRoutes } from './routes/catalog';
import { healthRoutes } from './routes/health';

export interface AppDeps {
  db: PrismaClient;
  logLevel?: string;
  version?: string;
}

/** Builds the API without starting it, so tests can call it with app.inject(). */
export function buildApp({ db, logLevel = 'info', version = 'dev' }: AppDeps): FastifyInstance {
  const app = Fastify({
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
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    categoryCache: CategoryCache;
  }
}
