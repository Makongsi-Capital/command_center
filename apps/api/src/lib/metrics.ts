import { Elysia } from 'elysia';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

const registry = new Registry();
collectDefaultMetrics({ register: registry });

const httpRequestsTotal = new Counter({
  name: 'cc_api_http_requests_total',
  help: 'Total HTTP requests handled by cc-api.',
  labelNames: ['method', 'path', 'status'] as const,
  registers: [registry],
});

const httpRequestDurationSeconds = new Histogram({
  name: 'cc_api_http_request_duration_seconds',
  help: 'HTTP request duration in seconds.',
  labelNames: ['method', 'path', 'status'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function normalizePath(path: string): string {
  return path.replace(UUID_PATTERN, ':id');
}

export function observeHttpRequest(input: {
  method: string;
  path: string;
  status: number;
  durationMs: number;
}): void {
  const labels = {
    method: input.method,
    path: normalizePath(input.path),
    status: String(input.status),
  };
  httpRequestsTotal.inc(labels);
  httpRequestDurationSeconds.observe(labels, input.durationMs / 1000);
}

export function metricsContentType(): string {
  return registry.contentType;
}

export function renderMetrics(): Promise<string> {
  return registry.metrics();
}

/**
 * Records request count and latency. Uses `onAfterHandle` (success) and
 * `onError` (failures) rather than `onAfterResponse`, so a scrape immediately
 * after a request already observes it. Must be registered before routes so its
 * `onRequest` hook covers them.
 */
export function metricsPlugin() {
  const startedAt = new WeakMap<Request, number>();

  const record = (request: Request, status: number): void => {
    const start = startedAt.get(request);
    if (start === undefined) return;
    const code = Number.isFinite(status) ? status : 200;
    observeHttpRequest({
      method: request.method,
      path: new URL(request.url).pathname,
      status: code,
      durationMs: performance.now() - start,
    });
  };

  return new Elysia({ name: 'metrics-plugin' })
    .onRequest(({ request }) => {
      startedAt.set(request, performance.now());
    })
    .onAfterHandle({ as: 'global' }, ({ request, set }) => {
      record(request, Number(set.status));
    })
    .onError({ as: 'global' }, ({ request, set }) => {
      record(request, Number(set.status));
    });
}
