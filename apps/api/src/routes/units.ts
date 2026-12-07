import type {
  IntegrationStatus,
  IntegrationSyncResult,
  Unit,
  UnitSummaryPayload,
} from '@cc/contracts';
import { Elysia, t } from 'elysia';
import { getDatabase } from '../lib/db';
import { envelope } from '../lib/http/envelope';
import { notFound } from '../lib/http/errors';
import { requestIdPlugin } from '../lib/http/plugins';

const DAY_MS = 86_400_000;

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export const unitRoutes = new Elysia({ name: 'units', tags: ['units'] })
  .use(requestIdPlugin)
  .get(
    '/units',
    async ({ requestId }) => {
      const db = getDatabase();
      const units = await db.unit.findMany({
        orderBy: { code: 'asc' },
        include: { cacheSummaries: { orderBy: { syncedAt: 'desc' }, take: 1 } },
      });

      const data: Unit[] = units.map((unit) => {
        const stored = unit.cacheSummaries[0];
        const summary = stored?.payload as UnitSummaryPayload | undefined;

        return {
          id: unit.id,
          code: unit.code,
          name: unit.name,
          slug: unit.slug,
          type: unit.type,
          status: unit.status,
          app_url: unit.appUrl,
          capabilities: unit.capabilities,
          last_synced_at: summary ? (summary.last_synced_at ?? null) : iso(stored?.syncedAt),
          stale_since: summary?.stale_since ?? null,
          open_errors: summary?.open_errors ?? 0,
        };
      });

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Daftar unit pada registry Command Center' } },
  )
  .get(
    '/integrations',
    async ({ requestId }) => {
      const db = getDatabase();
      const since = new Date(Date.now() - DAY_MS);

      const [units, failedRuns] = await Promise.all([
        db.unit.findMany({
          orderBy: { code: 'asc' },
          include: { syncCursors: { where: { stream: 'v1' }, take: 1 } },
        }),
        db.syncRun.groupBy({
          by: ['unitId'],
          where: { status: 'FAILED', startedAt: { gte: since } },
          _count: { _all: true },
        }),
      ]);

      const failedByUnit = new Map(failedRuns.map((row) => [row.unitId, row._count._all]));

      const data: IntegrationStatus[] = units.map((unit) => {
        const cursor = unit.syncCursors[0];

        return {
          unit_code: unit.code,
          unit_name: unit.name,
          status: unit.status,
          openapi_version: unit.openapiVersion ?? '—',
          last_sync_at: iso(cursor?.lastSyncedAt),
          cursor: cursor?.cursor ?? null,
          pending_records: cursor?.pendingRecords ?? 0,
          failed_runs_24h: failedByUnit.get(unit.id) ?? 0,
          capabilities: unit.capabilities,
        };
      });

      return envelope(data, requestId, { has_more: false, next_cursor: null });
    },
    { detail: { summary: 'Status integrasi per unit' } },
  )
  .post(
    '/integrations/sync',
    async ({ body, requestId, set }) => {
      const db = getDatabase();
      const unit = await db.unit.findUnique({ where: { code: body.unit_code } });

      if (!unit) throw notFound(`Unit "${body.unit_code}" tidak ditemukan.`);

      const run = await db.syncRun.create({
        data: {
          unitId: unit.id,
          stream: 'v1',
          status: 'QUEUED',
          startedAt: new Date(),
        },
      });

      set.status = 202;

      const result: IntegrationSyncResult = {
        queued: true,
        run_id: run.id,
        unit_code: unit.code,
      };

      return envelope(result, requestId);
    },
    {
      body: t.Object({ unit_code: t.String({ minLength: 1, maxLength: 64 }) }),
      detail: { summary: 'Antrekan sinkronisasi unit (diproses cc-worker)' },
    },
  );
