import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Supabase session pooler (port 5432) in staging/production; see .env.example. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Connections this process may hold. The Supabase instance allows 60 in total, shared with migrations and tools. */
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
});

export type Config = z.infer<typeof Env>;

/** Validates the environment once at startup. Errors name the variables but never echo their values. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = Env.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment:\n  ${problems.join('\n  ')}`);
}
