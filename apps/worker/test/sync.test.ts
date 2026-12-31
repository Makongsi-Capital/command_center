import { describe, expect, it } from 'bun:test';
import {
  BuRequestError,
  CursorExpiredError,
  type ChangesClient,
  type ChangesPage,
} from '../src/bu-client';
import type {
  CacheMutation,
  SyncRunContext,
  SyncRunStatus,
  SyncStore,
  SyncSummaryOutcome,
} from '../src/store';
import { dispatchQueuedRuns, processSyncRun, type SyncLogger } from '../src/sync';

const silentLogger: SyncLogger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

interface RunEntry {
  run: SyncRunContext;
  status: 'QUEUED' | 'RUNNING' | SyncRunStatus;
}

class MemoryStore implements SyncStore {
  runs = new Map<string, RunEntry>();
  cursors = new Map<string, string>();
  pages: Array<{
    unitId: string;
    stream: string;
    mutations: CacheMutation[];
    cursor: { watermark: Date } | null;
  }> = [];
  finished: Array<{
    runId: string;
    status: SyncRunStatus;
    records: number;
    error?: string | null;
  }> = [];
  errors: Array<Record<string, unknown>> = [];
  summaries: Array<{ unitId: string; unitCode: string; outcome: SyncSummaryOutcome }> = [];

  addRun(run: SyncRunContext): void {
    this.runs.set(run.runId, { run, status: 'QUEUED' });
  }

  async claimRun(runId: string): Promise<SyncRunContext | null> {
    const entry = this.runs.get(runId);
    if (!entry || entry.status !== 'QUEUED') return null;
    entry.status = 'RUNNING';
    return entry.run;
  }

  async listQueuedRuns(limit: number): Promise<string[]> {
    return [...this.runs.values()]
      .filter((entry) => entry.status === 'QUEUED')
      .slice(0, limit)
      .map((entry) => entry.run.runId);
  }

  async createScheduledRuns(): Promise<number> {
    return 0;
  }

  async readCursor(unitId: string, stream: string): Promise<string | null> {
    return this.cursors.get(`${unitId}:${stream}`) ?? null;
  }

  async applyPage(
    unitId: string,
    stream: string,
    mutations: CacheMutation[],
    cursor: { watermark: Date } | null,
  ): Promise<void> {
    this.pages.push({ unitId, stream, mutations, cursor });
    if (cursor) this.cursors.set(`${unitId}:${stream}`, cursor.watermark.toISOString());
  }

  async finishRun(
    runId: string,
    result: { status: SyncRunStatus; records: number; error?: string | null },
  ): Promise<void> {
    this.finished.push({ runId, ...result });
    const entry = this.runs.get(runId);
    if (entry) entry.status = result.status;
  }

  async recordError(input: {
    unitId: string;
    requestId: string;
    entity: string;
    errorCode: string;
    rawPayload?: unknown;
  }): Promise<void> {
    this.errors.push(input);
  }

  async updateSummary(
    unitId: string,
    unitCode: string,
    outcome: SyncSummaryOutcome,
  ): Promise<void> {
    this.summaries.push({ unitId, unitCode, outcome });
  }
}

interface FetchCall {
  since: string;
  cursor?: string;
  limit: number;
  requestId: string;
}

function scriptedClient(script: Array<ChangesPage | Error>): {
  client: ChangesClient;
  calls: FetchCall[];
} {
  let index = 0;
  const calls: FetchCall[] = [];
  return {
    calls,
    client: {
      async fetchChanges(params) {
        calls.push(params);
        const next = script[index];
        index += 1;
        if (!next) throw new Error('script exhausted');
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
}

const run: SyncRunContext = {
  runId: 'run-1',
  unitId: 'unit-1',
  unitCode: 'KENDALI',
  unitName: 'KENDALI Natara',
  appUrl: 'http://bu.local',
  stream: 'v1',
};

function page(events: ChangesPage['events'], meta: ChangesPage['meta'] = {}): ChangesPage {
  return { events, meta };
}

describe('processSyncRun', () => {
  it('syncs pages in order, maps supported entities and advances the cursor', async () => {
    const store = new MemoryStore();
    store.addRun(run);
    const { client, calls } = scriptedClient([
      page(
        [
          {
            entity: 'project',
            action: 'upsert',
            record: {
              id: 'p1',
              project_code: 'MAW-1',
              name: 'Proyek',
              owner_unit: 'KENDALI',
              status: 'ACTIVE',
              value: 1000,
              updated_at: '2026-12-01T10:00:00.000Z',
              version: 2,
            },
          },
          {
            entity: 'worker',
            action: 'upsert',
            record: { id: 'w1', name: 'Budi', updated_at: '2026-12-01T10:05:00.000Z' },
          },
        ],
        { has_more: true, next_cursor: 'cursor-2' },
      ),
      page(
        [
          {
            entity: 'obligation',
            action: 'upsert',
            record: {
              id: 'o1',
              unit_code: 'KENDALI',
              obligation_type: 'HOLDING_LOAN',
              counterparty: 'Holding',
              outstanding_value: 500,
              status: 'OPEN',
              updated_at: '2026-12-01T11:00:00.000Z',
              version: 1,
            },
          },
        ],
        { has_more: false, next_cursor: null },
      ),
    ]);

    const result = await processSyncRun(
      {
        store,
        createClient: () => client,
        logger: silentLogger,
        options: { batchSize: 100, maxPages: 10, overlapSeconds: 300 },
      },
      run.runId,
    );

    expect(result).toEqual({ status: 'SUCCESS', records: 3 });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      since: new Date(0).toISOString(),
      limit: 100,
      requestId: 'sync_run-1',
    });
    expect(calls[0]?.cursor).toBeUndefined();
    expect(calls[1]?.cursor).toBe('cursor-2');

    expect(store.pages).toHaveLength(2);
    expect(store.pages[0]?.mutations).toHaveLength(1);
    expect(store.pages[0]?.mutations[0]).toMatchObject({
      kind: 'upsert',
      entity: 'project',
      sourceId: 'p1',
      sourceVersion: '2',
    });
    expect(store.pages[0]?.cursor?.watermark.toISOString()).toBe('2026-12-01T10:05:00.000Z');
    expect(store.pages[1]?.cursor?.watermark.toISOString()).toBe('2026-12-01T11:00:00.000Z');

    expect(store.cursors.get('unit-1:v1')).toBe('2026-12-01T11:00:00.000Z');
    expect(store.finished).toEqual([
      { runId: 'run-1', status: 'SUCCESS', records: 3, error: null },
    ]);
    expect(store.summaries[0]?.outcome.ok).toBe(true);
  });

  it('applies the overlap window when an existing cursor is present', async () => {
    const store = new MemoryStore();
    store.addRun(run);
    store.cursors.set('unit-1:v1', '2026-12-01T12:00:00.000Z');
    const { client, calls } = scriptedClient([page([])]);

    const result = await processSyncRun(
      {
        store,
        createClient: () => client,
        logger: silentLogger,
        options: { batchSize: 50, maxPages: 10, overlapSeconds: 300 },
      },
      run.runId,
    );

    expect(result).toEqual({ status: 'SUCCESS', records: 0 });
    expect(calls[0]?.since).toBe('2026-12-01T11:55:00.000Z');
    expect(store.cursors.get('unit-1:v1')).toBe('2026-12-01T12:00:00.000Z');
    expect(store.pages[0]?.cursor).toBeNull();
  });

  it('marks the run PARTIAL when pagination hits the page budget', async () => {
    const store = new MemoryStore();
    store.addRun(run);
    const { client } = scriptedClient([
      page(
        [
          {
            entity: 'project',
            action: 'upsert',
            record: { id: 'p1', updated_at: '2026-12-01T10:00:00.000Z' },
          },
        ],
        { has_more: true, next_cursor: 'next' },
      ),
    ]);

    const result = await processSyncRun(
      {
        store,
        createClient: () => client,
        logger: silentLogger,
        options: { batchSize: 10, maxPages: 1, overlapSeconds: 300 },
      },
      run.runId,
    );

    expect(result).toEqual({ status: 'PARTIAL', records: 1 });
    expect(store.finished[0]?.status).toBe('PARTIAL');
  });

  it('records FAILED run, integration error and summary failure on upstream errors', async () => {
    const store = new MemoryStore();
    store.addRun(run);
    const { client } = scriptedClient([new BuRequestError('BU_UNAVAILABLE', 503, 'down')]);

    const result = await processSyncRun(
      {
        store,
        createClient: () => client,
        logger: silentLogger,
        options: { batchSize: 10, maxPages: 5, overlapSeconds: 300 },
      },
      run.runId,
    );

    expect(result).toEqual({ status: 'FAILED', records: 0 });
    expect(store.finished).toEqual([
      { runId: 'run-1', status: 'FAILED', records: 0, error: 'down' },
    ]);
    expect(store.errors).toEqual([
      {
        unitId: 'unit-1',
        requestId: 'sync_run-1',
        entity: 'changes',
        errorCode: 'BU_UNAVAILABLE',
        rawPayload: { status: 503, detail: 'down' },
      },
    ]);
    expect(store.summaries[0]?.outcome.ok).toBe(false);
  });

  it('falls back to a full backfill when the stored cursor has expired', async () => {
    const store = new MemoryStore();
    store.addRun(run);
    store.cursors.set('unit-1:v1', '2026-12-01T12:00:00.000Z');
    const { client, calls } = scriptedClient([
      new CursorExpiredError('too old'),
      page(
        [
          {
            entity: 'project',
            action: 'upsert',
            record: { id: 'p1', updated_at: '2026-12-02T00:00:00.000Z' },
          },
        ],
        { has_more: false },
      ),
    ]);

    const result = await processSyncRun(
      {
        store,
        createClient: () => client,
        logger: silentLogger,
        options: { batchSize: 10, maxPages: 5, overlapSeconds: 300 },
      },
      run.runId,
    );

    expect(result).toEqual({ status: 'SUCCESS', records: 1 });
    expect(calls[0]?.since).toBe('2026-12-01T11:55:00.000Z');
    expect(calls[1]?.since).toBe(new Date(0).toISOString());
    expect(calls[1]?.cursor).toBeUndefined();
    expect(store.cursors.get('unit-1:v1')).toBe('2026-12-02T00:00:00.000Z');
  });

  it('skips runs that are no longer queued', async () => {
    const store = new MemoryStore();
    const { client, calls } = scriptedClient([]);

    const result = await processSyncRun(
      {
        store,
        createClient: () => client,
        logger: silentLogger,
        options: { batchSize: 10, maxPages: 5, overlapSeconds: 300 },
      },
      'missing-run',
    );

    expect(result).toEqual({ status: 'SKIPPED', records: 0 });
    expect(calls).toHaveLength(0);
    expect(store.finished).toHaveLength(0);
  });
});

describe('dispatchQueuedRuns', () => {
  it('enqueues every queued run up to the limit', async () => {
    const store = new MemoryStore();
    store.addRun(run);
    store.addRun({ ...run, runId: 'run-2' });
    store.addRun({ ...run, runId: 'run-3' });
    const enqueued: string[] = [];

    const count = await dispatchQueuedRuns(
      store,
      async (runId) => {
        enqueued.push(runId);
      },
      silentLogger,
      2,
    );

    expect(count).toBe(2);
    expect(enqueued).toEqual(['run-1', 'run-2']);
  });
});
