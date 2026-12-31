import { createPrismaClient } from '@cc/db';
import { PgBoss } from 'pg-boss';
import { type ChangesClient, BuClient } from './bu-client';
import { parseEnv } from './env';
import { createLogger } from './logger';
import { createPrismaSyncStore } from './store';
import { dispatchQueuedRuns, processSyncRun, type SyncDependencies } from './sync';

const QUEUE_SYNC = 'integration.sync';
const QUEUE_DISPATCH = 'integration.dispatch';
const QUEUE_TICK = 'integration.tick';

const env = parseEnv();
const logger = createLogger(env);
const db = createPrismaClient({ connectionString: env.DATABASE_URL, maxConnections: 5 });
const store = createPrismaSyncStore(db);

const clients = new Map<string, BuClient>();
const createClient = (baseUrl: string): ChangesClient => {
  let client = clients.get(baseUrl);
  if (!client) {
    client = new BuClient({
      baseUrl,
      tokenUrl: env.BU_AUTH_TOKEN_URL,
      clientId: env.BU_CLIENT_ID,
      clientSecret: env.BU_CLIENT_SECRET,
      scope: env.BU_SCOPE,
      timeoutMs: env.INTEGRATION_TIMEOUT_MS,
      maxRetries: env.SYNC_MAX_RETRIES,
      retryBaseMs: env.SYNC_RETRY_BASE_MS,
    });
    clients.set(baseUrl, client);
  }
  return client;
};

const deps: SyncDependencies = {
  store,
  createClient,
  logger,
  options: {
    batchSize: env.SYNC_BATCH_SIZE,
    maxPages: env.SYNC_MAX_PAGES,
    overlapSeconds: env.SYNC_OVERLAP_SECONDS,
  },
};

const boss = new PgBoss({ connectionString: env.DATABASE_URL, schema: env.PG_BOSS_SCHEMA, max: 5 });
boss.on('error', (error) => logger.error({ err: error }, 'pg-boss error'));

let sweepTimer: ReturnType<typeof setInterval> | undefined;
let stopping = false;

async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'shutting down cc-worker');
  if (sweepTimer) clearInterval(sweepTimer);
  try {
    await boss.stop();
    await db.$disconnect();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'shutdown failed');
    process.exit(1);
  }
}

async function start(): Promise<void> {
  await boss.start();

  await boss.createQueue(QUEUE_SYNC, {
    retryLimit: 2,
    retryBackoff: true,
    retryDelay: 15,
    expireInSeconds: 900,
    deleteAfterSeconds: 86_400,
  });
  await boss.createQueue(QUEUE_DISPATCH, { retryLimit: 1, expireInSeconds: 120 });
  await boss.createQueue(QUEUE_TICK, { retryLimit: 1, expireInSeconds: 300 });

  await boss.work<{ runId: string }>(QUEUE_SYNC, { batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      await processSyncRun(deps, job.data.runId);
    }
  });

  const dispatch = (): Promise<number> =>
    dispatchQueuedRuns(
      store,
      async (runId) => {
        await boss.send(QUEUE_SYNC, { runId }, { singletonKey: runId });
      },
      logger,
      env.SYNC_BATCH_SIZE,
    );

  await boss.work(QUEUE_DISPATCH, { batchSize: 1 }, async () => {
    await dispatch();
  });

  await boss.work(QUEUE_TICK, { batchSize: 1 }, async () => {
    const created = await store.createScheduledRuns();
    if (created > 0) logger.info({ created }, 'scheduled incremental sync runs');
    await dispatch();
  });

  await boss.schedule(QUEUE_DISPATCH, '* * * * *');
  await boss.schedule(QUEUE_TICK, `*/${env.SYNC_INTERVAL_MINUTES} * * * *`);

  const sweep = async (): Promise<void> => {
    try {
      await dispatch();
    } catch (error) {
      logger.error({ err: error }, 'dispatch sweep failed');
    }
  };

  await sweep();
  sweepTimer = setInterval(() => {
    void sweep();
  }, env.SYNC_POLL_SECONDS * 1000);

  logger.info(
    {
      pollSeconds: env.SYNC_POLL_SECONDS,
      intervalMinutes: env.SYNC_INTERVAL_MINUTES,
      batchSize: env.SYNC_BATCH_SIZE,
    },
    'cc-worker listening for integration sync jobs',
  );
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}

start().catch((error) => {
  logger.fatal({ err: error }, 'failed to start cc-worker');
  void shutdown('startup-error');
});
