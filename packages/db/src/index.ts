import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export * from './generated/prisma/client';

/**
 * One client per process. Pass DATABASE_URL at runtime, or a test database URL in tests.
 * `poolMax` caps the connections this process holds (pg's default is 10).
 */
export function createPrismaClient(connectionString: string, { poolMax }: { poolMax?: number } = {}): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, ...(poolMax ? { max: poolMax } : {}) }) });
}
