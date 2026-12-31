import { Elysia } from 'elysia';
import type { AppLogger } from '../logger';
import { ApiError, buildProblem, type FieldError } from './errors';
import { getRequestId } from './request-id';

/** Exposes `requestId` to handlers and echoes it on every response. */
export const requestIdPlugin = new Elysia({ name: 'request-id' })
  .derive({ as: 'global' }, ({ request }) => ({ requestId: getRequestId(request) }))
  .onRequest(({ request, set }) => {
    set.headers['x-request-id'] = getRequestId(request);
  });

/** Emits one structured access log line per request. */
export function requestLogger(logger: AppLogger) {
  const startedAt = new WeakMap<Request, number>();

  return new Elysia({ name: 'request-logger' })
    .onRequest(({ request }) => {
      startedAt.set(request, performance.now());
    })
    .onAfterResponse({ as: 'global' }, ({ request, set }) => {
      const start = startedAt.get(request);
      if (start === undefined) return;

      const status = Number(set.status);
      const statusCode = Number.isFinite(status) ? status : 200;
      const path = new URL(request.url).pathname;
      const durationMs = performance.now() - start;

      logger.info(
        {
          request_id: getRequestId(request),
          method: request.method,
          path,
          status: statusCode,
          latency_ms: Math.round(durationMs * 10) / 10,
        },
        'request completed',
      );
    });
}

function toFieldErrors(error: unknown): FieldError[] {
  const details = (error as { all?: Array<{ path?: string; message?: string }> }).all;
  if (!Array.isArray(details)) return [];

  return details.map((detail) => ({
    field: (detail.path ?? '').replace(/^\//, '') || '(root)',
    code: 'INVALID',
    message: detail.message ?? 'Nilai tidak valid.',
  }));
}

/**
 * Converts thrown errors into the RFC 9457 `application/problem+json`
 * contract. Unexpected failures are logged with the request id but their
 * details are never leaked to the client.
 */
export function errorHandler(logger: AppLogger) {
  return new Elysia({ name: 'error-handler' }).onError(
    { as: 'global' },
    ({ code, error, request, set }) => {
      const requestId = getRequestId(request);
      const instance = new URL(request.url).pathname;

      set.headers['x-request-id'] = requestId;
      set.headers['content-type'] = 'application/problem+json; charset=utf-8';

      if (error instanceof ApiError) {
        set.status = error.status;
        return buildProblem(
          error.status,
          error.code,
          error.detail,
          instance,
          requestId,
          error.errors,
        );
      }

      const errorName = (error as { name?: string }).name;
      const prismaCode = (error as { code?: string }).code;
      const databaseUnavailable =
        errorName === 'PrismaClientInitializationError' ||
        prismaCode === 'P1001' ||
        prismaCode === 'P1002' ||
        prismaCode === 'P1017' ||
        prismaCode === 'P2024';

      if (databaseUnavailable) {
        logger.error(
          { err: error, request_id: requestId, method: request.method, path: instance },
          'database unavailable',
        );
        set.status = 503;
        return buildProblem(
          503,
          'UNAVAILABLE',
          'Database tidak dapat dihubungi.',
          instance,
          requestId,
        );
      }

      if (code === 'VALIDATION') {
        set.status = 422;
        return buildProblem(
          422,
          'VALIDATION_ERROR',
          'Payload request tidak valid.',
          instance,
          requestId,
          toFieldErrors(error),
        );
      }

      if (code === 'PARSE') {
        set.status = 400;
        return buildProblem(
          400,
          'BAD_REQUEST',
          'Body request bukan JSON yang valid.',
          instance,
          requestId,
        );
      }

      if (code === 'NOT_FOUND') {
        set.status = 404;
        return buildProblem(404, 'NOT_FOUND', 'Rute tidak ditemukan.', instance, requestId);
      }

      logger.error(
        { err: error, request_id: requestId, method: request.method, path: instance },
        'unhandled request error',
      );

      set.status = 500;
      return buildProblem(500, 'INTERNAL', 'Terjadi kesalahan internal.', instance, requestId);
    },
  );
}
