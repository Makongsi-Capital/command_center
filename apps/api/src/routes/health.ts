import { Elysia } from 'elysia';
import { runReadinessChecks } from '../lib/health';
import { envelope } from '../lib/http/envelope';
import { requestIdPlugin } from '../lib/http/plugins';

const startedAt = Date.now();

// The plugin is deduplicated by name when the app also installs it, but
// importing it here keeps `requestId` typed inside this module.
export const healthRoutes = new Elysia({ name: 'health', tags: ['health'] })
  .use(requestIdPlugin)
  .get(
    '/health',
    ({ requestId }) =>
      envelope(
        {
          status: 'ok',
          service: 'cc-api',
          uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
        },
        requestId,
      ),
    {
      detail: { summary: 'Liveness probe', description: 'Menandakan proses API berjalan.' },
    },
  )
  .get(
    '/health/ready',
    async ({ requestId, set }) => {
      const report = await runReadinessChecks();
      set.status = report.status === 'ok' ? 200 : 503;
      return envelope(report, requestId);
    },
    {
      detail: {
        summary: 'Readiness probe',
        description: 'Menjalankan seluruh pemeriksaan dependensi yang terdaftar.',
      },
    },
  );
