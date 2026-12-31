import { Elysia } from 'elysia';
import type { Env } from '../../env';
import { getDatabase } from '../db';
import { unauthenticated } from '../http/errors';
import { resolveSsoConfig } from './config';
import { principalFromUser, resolveBearerPrincipal, setPrincipal } from './principal';
import { SESSION_COOKIE, findSession, readCookie } from './session';

const PUBLIC_PATHS = new Set(['/v1/health', '/v1/health/ready']);

/**
 * Protects Command Center data routes once SSO is configured. Local sessions
 * set by the SSO callback and SSO access tokens (Bearer) are both accepted.
 * Health endpoints stay anonymous for probes.
 */
export function authGuard(env: Env) {
  const config = resolveSsoConfig(env);
  if (!config) return new Elysia({ name: 'auth-guard-disabled' });

  return new Elysia({ name: 'auth-guard' }).onBeforeHandle(
    { as: 'global' },
    async ({ request }) => {
      const path = new URL(request.url).pathname;
      if (!path.startsWith('/v1/') || PUBLIC_PATHS.has(path)) return;

      const token = readCookie(request, SESSION_COOKIE);
      if (token) {
        const session = await findSession(getDatabase(), token);
        if (
          session &&
          session.expiresAt.getTime() > Date.now() &&
          session.user.profile?.status !== 'SUSPENDED'
        ) {
          setPrincipal(request, principalFromUser(session.user));
          return;
        }
      }

      const bearer = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
      if (bearer) {
        try {
          const principal = await resolveBearerPrincipal(getDatabase(), config, bearer);
          if (principal) {
            setPrincipal(request, principal);
            return;
          }
        } catch {
          // Token tidak valid; lanjut ke 401.
        }
      }

      throw unauthenticated();
    },
  );
}
