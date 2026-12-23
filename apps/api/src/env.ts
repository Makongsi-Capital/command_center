import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';

/**
 * apps/api memiliki cwd sendiri saat dijalankan lewat `bun run --filter`,
 * sedangkan admin memakai satu `.env` di root monorepo. Muat file lokal lebih
 * dulu, lalu root sebagai fallback, tanpa menimpa environment dari shell.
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
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Comma-separated list. cc-web runs on a different origin in development.
  CORS_ORIGINS: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).optional(),
  // OIDC client registration for the external SSO (see ../../SSO/docs/plans/05-client-integration.md).
  SSO_ISSUER: z.string().url().optional(),
  SSO_CLIENT_ID: z.string().min(1).optional(),
  SSO_CLIENT_SECRET: z.string().min(1).optional(),
  SSO_REDIRECT_URI: z.string().url().optional(),
  SSO_AUDIENCE: z.string().url().optional(),
  SSO_POST_LOGOUT_REDIRECT_URI: z.string().url().optional(),
  AUTH_SESSION_TTL_SECONDS: z.coerce.number().int().min(60).max(43200).default(43200),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates process environment before the server starts so a bad config fails
 * fast instead of surfacing as a runtime error on the first request.
 */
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

export function parseCorsOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
