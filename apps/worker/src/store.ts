import type { UnitSummaryPayload } from '@cc/contracts';
import type { DatabaseClient, Prisma } from '@cc/db';

export type CacheEntity = 'project' | 'finance_entry' | 'intercompany_transaction' | 'obligation';

export interface CacheMutation {
  kind: 'upsert' | 'delete';
  entity: CacheEntity;
  sourceId: string;
  sourceVersion: string;
  period?: string;
  payload?: unknown;
}

export interface SyncRunContext {
  runId: string;
  unitId: string;
  unitCode: string;
  unitName: string;
  appUrl: string;
  stream: string;
}

export type SyncRunStatus = 'SUCCESS' | 'FAILED' | 'PARTIAL';

export interface SyncSummaryOutcome {
  ok: boolean;
  at: Date;
}

export interface SyncStore {
  claimRun(runId: string): Promise<SyncRunContext | null>;
  listQueuedRuns(limit: number): Promise<string[]>;
  createScheduledRuns(): Promise<number>;
  readCursor(unitId: string, stream: string): Promise<string | null>;
  applyPage(
    unitId: string,
    stream: string,
    mutations: CacheMutation[],
    cursor: { watermark: Date } | null,
  ): Promise<void>;
  finishRun(
    runId: string,
    result: { status: SyncRunStatus; records: number; error?: string | null },
  ): Promise<void>;
  recordError(input: {
    unitId: string;
    requestId: string;
    entity: string;
    errorCode: string;
    rawPayload?: unknown;
  }): Promise<void>;
  updateSummary(unitId: string, unitCode: string, outcome: SyncSummaryOutcome): Promise<void>;
}

function json(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function createPrismaSyncStore(db: DatabaseClient): SyncStore {
  return {
    async claimRun(runId) {
      const claimed = await db.syncRun.updateMany({
        where: { id: runId, status: 'QUEUED' },
        data: { status: 'RUNNING' },
      });
      if (claimed.count === 0) return null;

      const run = await db.syncRun.findUnique({
        where: { id: runId },
        include: { unit: true },
      });
      if (!run) return null;

      return {
        runId: run.id,
        unitId: run.unitId,
        unitCode: run.unit.code,
        unitName: run.unit.name,
        appUrl: run.unit.appUrl,
        stream: run.stream,
      };
    },

    async listQueuedRuns(limit) {
      const rows = await db.syncRun.findMany({
        where: { status: 'QUEUED' },
        orderBy: { startedAt: 'asc' },
        take: limit,
        select: { id: true },
      });
      return rows.map((row) => row.id);
    },

    async createScheduledRuns() {
      const units = await db.unit.findMany({
        where: { status: { in: ['ACTIVE', 'CONFORMANT'] }, appUrl: { not: '' } },
        select: { id: true },
      });

      let created = 0;
      for (const unit of units) {
        const active = await db.syncRun.count({
          where: { unitId: unit.id, status: { in: ['QUEUED', 'RUNNING'] } },
        });
        if (active > 0) continue;

        await db.syncRun.create({
          data: { unitId: unit.id, stream: 'v1', status: 'QUEUED', startedAt: new Date() },
        });
        created += 1;
      }
      return created;
    },

    async readCursor(unitId, stream) {
      const row = await db.syncCursor.findUnique({
        where: { unitId_stream: { unitId, stream } },
        select: { cursor: true },
      });
      return row?.cursor ?? null;
    },

    async applyPage(unitId, stream, mutations, cursor) {
      if (mutations.length > 0) {
        await db.$transaction(async (tx) => {
          for (const mutation of mutations) {
            const syncedAt = new Date();
            const sourceVersion = mutation.sourceVersion;

            if (mutation.entity === 'project') {
              if (mutation.kind === 'delete') {
                await tx.cacheProject.deleteMany({
                  where: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                });
              } else {
                const payload = json(mutation.payload);
                await tx.cacheProject.upsert({
                  where: {
                    sourceUnitId_sourceId: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                  },
                  create: {
                    sourceUnitId: unitId,
                    sourceId: mutation.sourceId,
                    sourceVersion,
                    syncedAt,
                    payload,
                  },
                  update: { sourceVersion, syncedAt, payload },
                });
              }
            } else if (mutation.entity === 'finance_entry') {
              if (mutation.kind === 'delete') {
                await tx.cacheFinanceEntry.deleteMany({
                  where: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                });
              } else {
                const payload = json(mutation.payload);
                const period = mutation.period ?? 'unknown';
                await tx.cacheFinanceEntry.upsert({
                  where: {
                    sourceUnitId_sourceId: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                  },
                  create: {
                    sourceUnitId: unitId,
                    sourceId: mutation.sourceId,
                    sourceVersion,
                    period,
                    syncedAt,
                    payload,
                  },
                  update: { sourceVersion, period, syncedAt, payload },
                });
              }
            } else if (mutation.entity === 'intercompany_transaction') {
              if (mutation.kind === 'delete') {
                await tx.cacheIntercompany.deleteMany({
                  where: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                });
              } else {
                const payload = json(mutation.payload);
                await tx.cacheIntercompany.upsert({
                  where: {
                    sourceUnitId_sourceId: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                  },
                  create: {
                    sourceUnitId: unitId,
                    sourceId: mutation.sourceId,
                    sourceVersion,
                    syncedAt,
                    payload,
                  },
                  update: { sourceVersion, syncedAt, payload },
                });
              }
            } else {
              if (mutation.kind === 'delete') {
                await tx.cacheObligation.deleteMany({
                  where: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                });
              } else {
                const payload = json(mutation.payload);
                await tx.cacheObligation.upsert({
                  where: {
                    sourceUnitId_sourceId: { sourceUnitId: unitId, sourceId: mutation.sourceId },
                  },
                  create: {
                    sourceUnitId: unitId,
                    sourceId: mutation.sourceId,
                    sourceVersion,
                    syncedAt,
                    payload,
                  },
                  update: { sourceVersion, syncedAt, payload },
                });
              }
            }
          }
        });
      }

      if (cursor) {
        const watermark = cursor.watermark.toISOString();
        await db.syncCursor.upsert({
          where: { unitId_stream: { unitId, stream } },
          create: {
            unitId,
            stream,
            cursor: watermark,
            lastSyncedAt: cursor.watermark,
            pendingRecords: 0,
          },
          update: { cursor: watermark, lastSyncedAt: cursor.watermark, pendingRecords: 0 },
        });
      }
    },

    async finishRun(runId, result) {
      await db.syncRun.update({
        where: { id: runId },
        data: {
          status: result.status,
          records: result.records,
          error: result.error ?? null,
          finishedAt: new Date(),
        },
      });
    },

    async recordError(input) {
      await db.integrationError.create({
        data: {
          unitId: input.unitId,
          requestId: input.requestId,
          entity: input.entity,
          errorCode: input.errorCode,
          rawPayload: input.rawPayload === undefined ? undefined : json(input.rawPayload),
        },
      });
    },

    async updateSummary(unitId, unitCode, outcome) {
      const existing = await db.cacheUnitSummary.findFirst({
        where: { sourceUnitId: unitId },
        orderBy: { syncedAt: 'desc' },
      });

      const base = (existing?.payload ?? {}) as Partial<UnitSummaryPayload>;
      const defaults: UnitSummaryPayload = {
        revenue: 0,
        intercompany: 0,
        receivables: 0,
        payables: 0,
        cash: 0,
        active_projects: 0,
        last_synced_at: null,
        stale_since: null,
        open_errors: 0,
        last_error_at: null,
      };
      const merged: UnitSummaryPayload = { ...defaults, ...base };
      let payload: UnitSummaryPayload;
      let syncedAt = existing?.syncedAt ?? outcome.at;

      if (outcome.ok) {
        payload = {
          ...merged,
          last_synced_at: outcome.at.toISOString(),
          stale_since: null,
          open_errors: 0,
        };
        syncedAt = outcome.at;
      } else {
        payload = {
          ...merged,
          stale_since: merged.stale_since ?? outcome.at.toISOString(),
          open_errors: (merged.open_errors ?? 0) + 1,
          last_error_at: outcome.at.toISOString(),
        };
      }

      if (existing) {
        await db.cacheUnitSummary.update({
          where: { id: existing.id },
          data: { syncedAt, payload: json(payload) },
        });
      } else {
        await db.cacheUnitSummary.create({
          data: {
            sourceUnitId: unitId,
            sourceId: `summary:${unitCode}`,
            sourceVersion: '1.0.0',
            syncedAt,
            payload: json(payload),
          },
        });
      }
    },
  };
}
