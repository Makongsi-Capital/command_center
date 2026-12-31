import { cors } from '@elysiajs/cors';
import { openapi } from '@elysiajs/openapi';
import { Elysia } from 'elysia';
import { type Env, parseCorsOrigins } from './env';
import { configureDatabase } from './lib/db';
import { authGuard } from './lib/auth/guard';
import { errorHandler, requestIdPlugin, requestLogger } from './lib/http/plugins';
import { type AppLogger, createLogger } from './lib/logger';
import { metricsPlugin } from './lib/metrics';
import { createV1Routes } from './routes';
import { authRoutes } from './routes/auth';
import { metricsRoutes } from './routes/metrics';

export interface CreateAppOptions {
  env: Env;
  logger?: AppLogger;
}

/**
 * Builds the HTTP app without listening, so tests and the server entrypoint
 * share exactly the same middleware stack.
 */
export function createApp({ env, logger = createLogger(env) }: CreateAppOptions) {
  configureDatabase(env);

  return new Elysia({ name: 'cc-api' })
    .use(requestIdPlugin)
    .use(errorHandler(logger))
    .use(requestLogger(logger))
    .use(metricsPlugin())
    .use(
      cors({
        origin: parseCorsOrigins(env.CORS_ORIGINS),
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: [
          'accept',
          'authorization',
          'content-type',
          'idempotency-key',
          'if-match',
          'x-request-id',
        ],
        exposeHeaders: [
          'X-Request-Id',
          'X-RateLimit-Limit',
          'X-RateLimit-Remaining',
          'X-RateLimit-Reset',
          'Retry-After',
        ],
      }),
    )
    .use(
      openapi({
        path: '/docs',
        documentation: {
          info: {
            title: 'MAW Command Center API',
            version: '1.0.0',
            description:
              'API internal Command Center. Semua respons sukses memakai envelope {data, meta}; ' +
              'error memakai RFC 9457 application/problem+json.',
          },
        },
      }),
    )
    .use(metricsRoutes)
    .use(authRoutes(env, logger))
    .use(authGuard(env))
    .use(createV1Routes(logger));
}
