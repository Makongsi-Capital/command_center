import { createPrismaClient, type DatabaseClient } from '@cc/db';
import type { Env } from '../env';
import { registerReadinessCheck } from './health';
import { ApiError } from './http/errors';

let client: DatabaseClient | null = null;
let configuredUrl: string | null = null;

/** Called once per app instance; registers the Postgres readiness probe. */
export function configureDatabase(env: Pick<Env, 'DATABASE_URL'>): void {
  configuredUrl = env.DATABASE_URL ?? null;

  registerReadinessCheck('postgres', async () => {
    if (!configuredUrl) throw new Error('DATABASE_URL belum dikonfigurasi.');
    await getDatabase().$queryRaw`SELECT 1`;
  });
}

export function getDatabase(): DatabaseClient {
  if (!configuredUrl) {
    throw new ApiError(503, 'UNAVAILABLE', 'Database belum dikonfigurasi pada cc-api.');
  }

  client ??= createPrismaClient({
    connectionString: configuredUrl,
    maxConnections: 10,
  });

  return client;
}

export async function closeDatabase(): Promise<void> {
  await client?.$disconnect();
  client = null;
}
