import pino, { type Logger } from 'pino';
import type { Env } from './env';

export type AppLogger = Logger;

export function createLogger(env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>): AppLogger {
  return pino({
    level: env.LOG_LEVEL,
    base: { service: 'cc-worker', env: env.NODE_ENV },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'headers.authorization',
        '*.password',
        '*.token',
        '*.access_token',
        '*.refresh_token',
        '*.secret',
        '*.client_secret',
      ],
      censor: '[redacted]',
    },
  });
}
