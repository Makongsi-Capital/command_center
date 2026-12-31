import type {
  IntegrationStatus,
  IntegrationSyncResult,
  Unit,
  UnitStatus,
  UnitSummaryPayload,
} from '@cc/contracts';
import type { Prisma } from '@cc/db';
import { Elysia, t } from 'elysia';
import { writeAudit } from '../lib/audit';
import { assertPermission } from '../lib/auth/principal';
import { getDatabase } from '../lib/db';
import { envelope } from '../lib/http/envelope';
import { badRequest, conflict, notFound, validationFailed } from '../lib/http/errors';
import { requestIdPlugin } from '../lib/http/plugins';
import type { AppLogger } from '../lib/logger';

const DAY_MS = 86_400_000;
const CODE_PATTERN = /^[A-Z0-9_]{2,32}$/;

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function prismaErrorCode(error: unknown): string | undefined {
  return (error as { code?: string }).code;
}

interface UnitRow {
  id: string;
  code: string;
  name: string;
  slug: string;
  type: string;
  status: UnitStatus;
  appUrl: string;
  capabilities: string[];
  openapiVersion?: string | null;
  cacheSummaries?: Array<{ syncedAt: Date; payload: unknown }>;
}

function mapUnit(unit: UnitRow): Unit {
  const stored = unit.cacheSummaries?.[0];
  const summary = stored?.payload as UnitSummaryPayload | undefined;

  let lastSyncedAt: string | null = null;
  if (summary) lastSyncedAt = summary.last_synced_at ?? null;
  else if (stored) lastSyncedAt = iso(stored.syncedAt);

  return {
    id: unit.id,
    code: unit.code,
    name: unit.name,
    slug: unit.slug,
    type: unit.type,
    status: unit.status,
    app_url: unit.appUrl,
    capabilities: unit.capabilities,
    last_synced_at: lastSyncedAt,
    stale_since: summary?.stale_since ?? null,
    open_errors: summary?.open_errors ?? 0,
  };
}

function unitSnapshot(unit: UnitRow) {
  return {
    code: unit.code,
    name: unit.name,
    slug: unit.slug,
    type: unit.type,
    status: unit.status,
    app_url: unit.appUrl,
    capabilities: unit.capabilities,
    openapi_version: unit.openapiVersion ?? null,
  };
}

const unitStatusSchema = t.Union([
  t.Literal('UNREGISTERED'),
  t.Literal('PENDING'),
  t.Literal('CONFORMANT'),
  t.Literal('ACTIVE'),
  t.Literal('SUSPENDED'),
]);

const unitFields = {
  name: t.String({ minLength: 1, maxLength: 120 }),
  slug: t.String({
    minLength: 2,
    maxLength: 48,
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
  }),
  type: t.String({ minLength: 1, maxLength: 80 }),
  status: unitStatusSchema,
  app_url: t.String({ maxLength: 300 }),
  capabilities: t.Array(t.String({ minLength: 1, maxLength: 48 }), { maxItems: 32 }),
  openapi_version: t.Union([t.String({ maxLength: 32 }), t.Null()]),
};

const createUnitBody = t.Object({
  code: t.String({ minLength: 2, maxLength: 32, pattern: '^[A-Za-z0-9_]+$' }),
  name: unitFields.name,
  slug: t.Optional(unitFields.slug),
  type: unitFields.type,
  status: t.Optional(unitFields.status),
  app_url: t.Optional(unitFields.app_url),
  capabilities: t.Optional(unitFields.capabilities),
  openapi_version: t.Optional(unitFields.openapi_version),
});

const updateUnitBody = t.Object({
  name: t.Optional(unitFields.name),
  slug: t.Optional(unitFields.slug),
  type: t.Optional(unitFields.type),
  status: t.Optional(unitFields.status),
  app_url: t.Optional(unitFields.app_url),
  capabilities: t.Optional(unitFields.capabilities),
  openapi_version: t.Optional(unitFields.openapi_version),
});

const unitParams = t.Object({ code: t.String({ minLength: 1, maxLength: 64 }) });

export function unitRoutes(logger: AppLogger) {
  return new Elysia({ name: 'units', tags: ['units'] })
    .use(requestIdPlugin)
    .get(
      '/units',
      async ({ requestId }) => {
        const db = getDatabase();
        const units = await db.unit.findMany({
          orderBy: { code: 'asc' },
          include: { cacheSummaries: { orderBy: { syncedAt: 'desc' }, take: 1 } },
        });

        const data: Unit[] = units.map((unit) => mapUnit(unit));

        return envelope(data, requestId, { has_more: false, next_cursor: null });
      },
      { detail: { summary: 'Daftar unit pada registry Command Center' } },
    )
    .post(
      '/units',
      async ({ request, body, requestId, set }) => {
        assertPermission(request, 'unit.write');
        const db = getDatabase();

        const code = body.code.trim().toUpperCase();
        const slug = (body.slug?.trim() || code.toLowerCase().replace(/_/g, '-')).toLowerCase();

        if (!CODE_PATTERN.test(code)) {
          throw validationFailed('Kode unit tidak valid.', [
            {
              field: 'code',
              code: 'INVALID',
              message: 'Gunakan huruf, angka, dan garis bawah (2-32 karakter).',
            },
          ]);
        }

        const duplicate = await db.unit.findFirst({ where: { OR: [{ code }, { slug }] } });
        if (duplicate) {
          throw conflict(`Unit dengan kode atau slug "${duplicate.code}" sudah ada.`);
        }

        const created = await db.unit.create({
          data: {
            code,
            name: body.name.trim(),
            slug,
            type: body.type.trim(),
            status: body.status ?? 'PENDING',
            appUrl: body.app_url?.trim() ?? '',
            capabilities: body.capabilities ?? [],
            openapiVersion: body.openapi_version ?? null,
          },
        });

        await writeAudit(db, logger, {
          request,
          requestId,
          action: 'unit.create',
          entity: 'unit',
          entityId: created.id,
          after: unitSnapshot(created),
          unitId: created.id,
        });

        set.status = 201;
        return envelope(mapUnit(created), requestId);
      },
      {
        body: createUnitBody,
        detail: { summary: 'Daftarkan unit baru pada registry' },
      },
    )
    .patch(
      '/units/:code',
      async ({ request, params, body, requestId }) => {
        const db = getDatabase();
        const existing = await db.unit.findFirst({
          where: {
            OR: [{ code: params.code.toUpperCase() }, { slug: params.code.toLowerCase() }],
          },
        });
        if (!existing) throw notFound(`Unit "${params.code}" tidak ditemukan.`);

        assertPermission(request, 'unit.write', existing.code);

        const data: Prisma.UnitUpdateInput = {};
        if (body.name !== undefined) data.name = body.name.trim();
        if (body.slug !== undefined) data.slug = body.slug.trim().toLowerCase();
        if (body.type !== undefined) data.type = body.type.trim();
        if (body.status !== undefined) data.status = body.status;
        if (body.app_url !== undefined) data.appUrl = body.app_url.trim();
        if (body.capabilities !== undefined) data.capabilities = body.capabilities;
        if (body.openapi_version !== undefined) data.openapiVersion = body.openapi_version;

        if (Object.keys(data).length === 0) {
          throw badRequest('Tidak ada field yang diubah.');
        }

        let updated;
        try {
          updated = await db.unit.update({ where: { id: existing.id }, data });
        } catch (error) {
          if (prismaErrorCode(error) === 'P2002') {
            throw conflict('Slug unit sudah dipakai unit lain.');
          }
          throw error;
        }

        await writeAudit(db, logger, {
          request,
          requestId,
          action: 'unit.update',
          entity: 'unit',
          entityId: existing.id,
          before: unitSnapshot(existing),
          after: unitSnapshot(updated),
          unitId: existing.id,
        });

        return envelope(mapUnit(updated), requestId);
      },
      {
        params: unitParams,
        body: updateUnitBody,
        detail: { summary: 'Perbarui data unit pada registry' },
      },
    )
    .delete(
      '/units/:code',
      async ({ request, params, requestId, set }) => {
        const db = getDatabase();
        const existing = await db.unit.findFirst({
          where: {
            OR: [{ code: params.code.toUpperCase() }, { slug: params.code.toLowerCase() }],
          },
        });
        if (!existing) throw notFound(`Unit "${params.code}" tidak ditemukan.`);

        assertPermission(request, 'unit.write', existing.code);

        if (existing.code === 'GROUP') {
          throw conflict('Unit GROUP tidak dapat dihapus.');
        }

        try {
          await db.unit.delete({ where: { id: existing.id } });
        } catch (error) {
          if (prismaErrorCode(error) === 'P2003') {
            throw conflict('Unit masih direferensikan data lain dan tidak dapat dihapus.');
          }
          throw error;
        }

        await writeAudit(db, logger, {
          request,
          requestId,
          action: 'unit.delete',
          entity: 'unit',
          entityId: existing.id,
          before: unitSnapshot(existing),
        });

        set.status = 204;
        return;
      },
      {
        params: unitParams,
        detail: { summary: 'Hapus unit dari registry' },
      },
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
}
