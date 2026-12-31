import { Elysia } from 'elysia';
import { metricsContentType, renderMetrics } from '../lib/metrics';

export const metricsRoutes = new Elysia({ name: 'metrics', tags: ['observability'] }).get(
  '/metrics',
  async ({ set }) => {
    set.headers['content-type'] = metricsContentType();
    return renderMetrics();
  },
  { detail: { summary: 'Metrik Prometheus cc-api' } },
);
