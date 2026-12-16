import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@rp/db';

// Attempt counts in the database (the RateLimit table that sign-in's limits use, under their own key prefix), so a
// restart or a second API process doesn't reset them. Each count is one atomic upsert over a fixed window, so attempts
// sent together are all counted.

/** Counts an attempt for `key` and returns the count in the current window (starting at 1). */
export async function countAttempt(db: PrismaClient, key: string, windowMs: number): Promise<number> {
  const now = BigInt(Date.now());
  const windowStart = now - BigInt(windowMs);
  const [row] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" (id, key, count, "lastRequest") VALUES (${randomUUID()}::uuid, ${key}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN "RateLimit"."lastRequest" < ${windowStart} THEN 1 ELSE "RateLimit".count + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" < ${windowStart} THEN ${now} ELSE "RateLimit"."lastRequest" END
    RETURNING count`;
  // Now and then, clear this prefix's finished windows, so the table stays small.
  if (Math.random() < 0.01) {
    const prefix = `${key.split(':')[0]}:%`;
    await db.$executeRaw`DELETE FROM "RateLimit" WHERE key LIKE ${prefix} AND "lastRequest" < ${windowStart}`;
  }
  return row!.count;
}

/** The attempt succeeded: it doesn't count. */
export async function giveBack(db: PrismaClient, key: string): Promise<void> {
  await db.$executeRaw`UPDATE "RateLimit" SET count = GREATEST(count - 1, 0) WHERE key = ${key}`;
}
