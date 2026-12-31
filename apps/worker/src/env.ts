import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';

/**
 * Sama seperti cc-api: muat `.env` lokal worker lalu `.env` root monorepo
 * tanpa menimpa environment dari shell.
 */
function loadEnvFile(file: URL): void {
  if (!existsSync(file)) return;

  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    if (!key || key in process.env) continue;

    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

loadEnvFile(new URL('../.env', import.meta.url));
loadEnvFile(new URL('../../../.env', import.meta.url));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SYNC_POLL_SECONDS: z.coerce.number().int().min(5).max(3600).default(15),
  SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(60).default(5),
  SYNC_BATCH_SIZE: z.coerce.number().int().min(1).max(200).default(100),
  SYNC_MAX_PAGES: z.coerce.number().int().min(1).max(1000).default(20),
  SYNC_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(5),
  SYNC_RETRY_BASE_MS: z.coerce.number().int().min(10).max(60_000).default(500),
  SYNC_OVERLAP_SECONDS: z.coerce.number().int().min(0).max(3600).default(300),
  INTEGRATION_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(10_000),
  BU_AUTH_TOKEN_URL: z.string().url().optional(),
  BU_CLIENT_ID: z.string().min(1).optional(),
  BU_CLIENT_SECRET: z.string().min(1).optional(),
  BU_SCOPE: z.string().min(1).default('bu.read'),
  PG_BOSS_SCHEMA: z.string().min(1).default('pgboss'),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return result.data;
}
