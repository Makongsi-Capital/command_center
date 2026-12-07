import { defineConfig } from 'prisma/config';

// Bun menjalankan script dengan cwd packages/db. Default ini menunjuk ke
// PostgreSQL development dari infra/compose.dev.yml; produksi wajib mengisi
// DATABASE_URL lewat environment.
const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://cc:cc@localhost:5434/cc';
const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'bun prisma/seed.ts',
  },
  datasource: {
    url: databaseUrl,
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});
