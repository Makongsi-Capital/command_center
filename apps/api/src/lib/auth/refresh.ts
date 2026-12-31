import type { DatabaseClient } from '@cc/db';
import type { SsoConfig } from './config';
import { getDiscovery, refreshAccessToken } from './oidc';

const REFRESH_SKEW_MS = 60_000;

interface SessionTokens {
  id: string;
  refreshToken: string | null;
  accessToken: string | null;
  accessTokenExpiresAt: Date | null;
  expiresAt: Date;
}

export interface RefreshLogger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
}

const inFlight = new Map<string, Promise<unknown>>();

/** Test helper: clears single-flight refresh state. */
export function resetRefreshState(): void {
  inFlight.clear();
}

/**
 * Refreshes the OAuth tokens of a still-valid local session when its access
 * token has expired (or is about to). Never resurrects an expired local
 * session: local session lifetime stays capped by the login-time TTL so
 * central SSO logout remains effective once the local cookie expires.
 *
 * Refresh is single-flight per session id. Failures are logged and leave the
 * current session untouched.
 */
export async function maybeRefreshSession(
  db: DatabaseClient,
  config: SsoConfig | null,
  session: SessionTokens,
  logger: RefreshLogger,
): Promise<boolean> {
  if (!config || !session.refreshToken) return false;
  if (session.expiresAt.getTime() <= Date.now()) return false;

  const accessExpiresAt = session.accessTokenExpiresAt?.getTime() ?? 0;
  if (session.accessToken && accessExpiresAt > Date.now() + REFRESH_SKEW_MS) {
    return false;
  }

  const existing = inFlight.get(session.id);
  if (existing) {
    await existing;
    return true;
  }

  const task = (async () => {
    try {
      const discovery = await getDiscovery(config);
      const tokens = await refreshAccessToken(config, discovery, session.refreshToken as string);
      const accessTokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);

      await db.userSession.update({
        where: { id: session.id },
        data: {
          accessToken: tokens.access_token,
          accessTokenExpiresAt,
          ...(tokens.id_token ? { idToken: tokens.id_token } : {}),
          ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
        },
      });
      logger.info({ sessionId: session.id }, 'session tokens refreshed');
    } catch (error) {
      logger.warn({ err: error, sessionId: session.id }, 'session token refresh failed');
    }
  })();

  inFlight.set(session.id, task);
  try {
    await task;
  } finally {
    inFlight.delete(session.id);
  }
  return true;
}
