import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.ts';

export { Prisma, PrismaClient } from '../generated/prisma/client.ts';
export * from '../generated/prisma/enums.ts';
export type * from '../generated/prisma/models.ts';

export interface CreatePrismaClientOptions {
  connectionString: string;
  maxConnections?: number;
}

export type DatabaseClient = PrismaClient;

/**
 * Creates a Prisma Client backed by the PostgreSQL driver adapter. The client
 * is intentionally created per process/caller; apps own its lifecycle.
 */
export function createPrismaClient({
  connectionString,
  maxConnections,
}: CreatePrismaClientOptions): PrismaClient {
  const adapter = new PrismaPg({
    connectionString,
    ...(maxConnections ? { max: maxConnections } : {}),
  });

  return new PrismaClient({ adapter });
}
