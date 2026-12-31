import {
  type ChangesClient,
  CursorExpiredError,
  type ChangesPage,
  InvalidPayloadError,
  BuRequestError,
} from './bu-client';
import { mapChangeEvent } from './mappers';
import type { CacheMutation, SyncStore, SyncRunStatus } from './store';

export interface SyncLogger {
  debug(obj: unknown, msg?: string): void;
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

export interface SyncOptions {
  batchSize: number;
  maxPages: number;
  overlapSeconds: number;
}

export interface SyncDependencies {
  store: SyncStore;
  createClient: (baseUrl: string) => ChangesClient;
  logger: SyncLogger;
  options: SyncOptions;
  now?: () => Date;
}

export interface SyncResult {
  status: SyncRunStatus | 'SKIPPED';
  records: number;
}

const EPOCH = new Date(0).toISOString();

function maxRecordedAt(events: ChangesPage['events']): Date | null {
  let latest: Date | null = null;
  for (const event of events) {
    const raw = event.record.updated_at;
    if (typeof raw !== 'string') continue;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) continue;
    if (!latest || parsed > latest) latest = parsed;
  }
  return latest;
}

function describeError(error: unknown): {
  errorCode: string;
  message: string;
  rawPayload: Record<string, unknown> | null;
} {
  if (error instanceof CursorExpiredError) {
    return { errorCode: 'CURSOR_EXPIRED', message: error.message, rawPayload: null };
  }
  if (error instanceof InvalidPayloadError) {
    return {
      errorCode: 'INVALID_PAYLOAD',
      message: error.detail,
      rawPayload: { detail: error.detail },
    };
  }
  if (error instanceof BuRequestError) {
    return {
      errorCode: error.code,
      message: error.message,
      rawPayload: { status: error.status, detail: error.message },
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { errorCode: 'SYNC_FAILED', message, rawPayload: { detail: message } };
}

function resolveSince(
  cursor: string | null,
  overlapSeconds: number,
): { since: string; watermark: Date | null; usingCursor: boolean } {
  if (!cursor) return { since: EPOCH, watermark: null, usingCursor: false };

  const parsed = new Date(cursor);
  if (Number.isNaN(parsed.getTime())) {
    return { since: cursor, watermark: null, usingCursor: true };
  }

  const overlapped = new Date(parsed.getTime() - overlapSeconds * 1000);
  return { since: overlapped.toISOString(), watermark: parsed, usingCursor: true };
}

/**
 * Memproses satu `sync_runs` QUEUED: membaca change feed BU halaman demi
 * halaman, memetakan event ke mutasi cache, commit per halaman lalu menyimpan
 * cursor baru. Kegagalan dicatat ke `sync_runs`, `integration_errors`, dan
 * ringkasan unit tanpa melempar ke pemanggil.
 */
export async function processSyncRun(deps: SyncDependencies, runId: string): Promise<SyncResult> {
  const { store, logger, options } = deps;
  const now = deps.now ?? (() => new Date());

  const run = await store.claimRun(runId);
  if (!run) {
    logger.debug({ runId }, 'sync run not queued; skipping');
    return { status: 'SKIPPED', records: 0 };
  }

  const requestId = `sync_${run.runId}`;
  let records = 0;

  try {
    if (!run.appUrl) {
      throw new BuRequestError(
        'UNIT_NOT_CONFIGURED',
        400,
        `Unit ${run.unitCode} belum memiliki URL aplikasi.`,
      );
    }

    const client = deps.createClient(run.appUrl);
    const existingCursor = await store.readCursor(run.unitId, run.stream);
    const resolved = resolveSince(existingCursor, options.overlapSeconds);

    let querySince = resolved.since;
    let existingWatermark = resolved.watermark;
    let usingCursor = resolved.usingCursor;
    let lastWatermark: Date | null = null;
    let pageCursor: string | undefined;
    let resetToFull = false;
    let truncated = false;
    let pages = 0;

    for (let page = 0; page < options.maxPages; page += 1) {
      let result: ChangesPage;
      try {
        result = await client.fetchChanges({
          since: querySince,
          cursor: pageCursor,
          limit: options.batchSize,
          requestId,
        });
      } catch (error) {
        if (error instanceof CursorExpiredError && usingCursor && !resetToFull) {
          logger.warn(
            { runId, unitCode: run.unitCode },
            'cursor expired; falling back to full backfill',
          );
          resetToFull = true;
          usingCursor = false;
          existingWatermark = null;
          lastWatermark = null;
          querySince = EPOCH;
          pageCursor = undefined;
          result = await client.fetchChanges({
            since: querySince,
            cursor: undefined,
            limit: options.batchSize,
            requestId,
          });
        } else {
          throw error;
        }
      }

      pages += 1;
      const mutations: CacheMutation[] = [];
      for (const event of result.events) {
        records += 1;
        const mutation = mapChangeEvent(event);
        if (mutation) mutations.push(mutation);
      }

      const pageWatermark = maxRecordedAt(result.events);
      if (pageWatermark && (!lastWatermark || pageWatermark > lastWatermark)) {
        lastWatermark = pageWatermark;
      }

      const advance =
        lastWatermark && (!existingWatermark || lastWatermark > existingWatermark)
          ? lastWatermark
          : null;

      await store.applyPage(
        run.unitId,
        run.stream,
        mutations,
        advance ? { watermark: advance } : null,
      );
      if (advance) existingWatermark = advance;

      const hasMore = result.meta.has_more === true;
      pageCursor = result.meta.next_cursor ?? undefined;

      if (!hasMore) break;
      if (!pageCursor) {
        truncated = true;
        break;
      }
      if (page === options.maxPages - 1) truncated = true;
    }

    const status: SyncRunStatus = truncated ? 'PARTIAL' : 'SUCCESS';
    await store.finishRun(run.runId, { status, records, error: null });
    await store.updateSummary(run.unitId, run.unitCode, { ok: true, at: now() });
    logger.info({ runId, unitCode: run.unitCode, status, records, pages }, 'sync run finished');
    return { status, records };
  } catch (error) {
    const described = describeError(error);

    try {
      await store.finishRun(run.runId, {
        status: 'FAILED',
        records,
        error: described.message,
      });
      await store.recordError({
        unitId: run.unitId,
        requestId,
        entity: 'changes',
        errorCode: described.errorCode,
        rawPayload: described.rawPayload ?? undefined,
      });
      await store.updateSummary(run.unitId, run.unitCode, { ok: false, at: now() });
    } catch (recordFailure) {
      logger.error({ runId, err: recordFailure }, 'failed to record sync run failure');
    }

    logger.error(
      { runId, unitCode: run.unitCode, err: error, errorCode: described.errorCode },
      'sync run failed',
    );
    return { status: 'FAILED', records };
  }
}

export async function dispatchQueuedRuns(
  store: SyncStore,
  enqueue: (runId: string) => Promise<void>,
  logger: SyncLogger,
  limit: number,
): Promise<number> {
  const runIds = await store.listQueuedRuns(limit);
  for (const runId of runIds) {
    await enqueue(runId);
  }
  if (runIds.length > 0) {
    logger.debug({ count: runIds.length }, 'queued sync runs dispatched');
  }
  return runIds.length;
}
