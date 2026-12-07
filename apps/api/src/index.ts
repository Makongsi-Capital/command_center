import { createApp } from './app';
import { parseEnv } from './env';
import { closeDatabase } from './lib/db';
import { createLogger } from './lib/logger';

const env = parseEnv();
const logger = createLogger(env);
const app = createApp({ env, logger });

try {
  app.listen(env.PORT);
  logger.info({ port: env.PORT }, 'cc-api listening');
} catch (error) {
  logger.fatal({ err: error }, 'failed to start cc-api');
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    logger.info({ signal }, 'shutting down cc-api');
    void app
      .stop()
      .then(() => closeDatabase())
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  });
}
