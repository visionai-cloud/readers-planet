import { createPrismaClient } from '../src/index';
import { seed } from '../src/seed';

// Sample data is for local databases only. Refuse anything else unless explicitly allowed.
const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL (see .env.example).');
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', 'postgres'].includes(host) && process.env.ALLOW_SAMPLE_SEED !== '1') {
  throw new Error(`Refusing to load sample data into ${host}. Set ALLOW_SAMPLE_SEED=1 to override.`);
}

const db = createPrismaClient(url);
try {
  await seed(db);
  console.log('Sample data loaded.');
} finally {
  await db.$disconnect();
}
