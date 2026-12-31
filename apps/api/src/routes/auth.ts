import { Elysia } from 'elysia';
import type { Env } from '../env';
import { writeAudit } from '../lib/audit';
import { resolveSsoConfig, type SsoConfig } from '../lib/auth/config';
import {
  buildAuthorizeUrl,
  buildEndSessionUrl,
  exchangeAuthorizationCode,
  fetchUserInfo,
  getDiscovery,
  getEndSessionEndpoint,
  verifyIdToken,
} from '../lib/auth/oidc';
import { maybeRefreshSession } from '../lib/auth/refresh';
import {
  SESSION_COOKIE,
  TX_COOKIE,
  createSession,
  findSession,
  readCookie,
  serializeCookie,
} from '../lib/auth/session';
import {
  createAuthTransaction,
  openTransaction,
  sealTransaction,
  timingSafeEqualStrings,
} from '../lib/auth/tx';
import { AuthFlowError, resolveAppUser, toSessionUser } from '../lib/auth/users';
import { getDatabase } from '../lib/db';
import { getRequestId } from '../lib/http/request-id';
import type { AppLogger } from '../lib/logger';

const ERROR_CODES = /^[a-z0-9_]{1,64}$/;

function errorRedirect(config: SsoConfig, code: string, cookie?: string, silent = false): Response {
  const safeCode = ERROR_CODES.test(code) ? code : 'sso_error';
  const url = new URL('/login', config.adminOrigin);
  url.searchParams.set('sso_error', safeCode);
  if (silent) url.searchParams.set('silent', '1');

  const response = new Response(null, {
    status: 303,
    headers: { location: url.toString(), 'cache-control': 'no-store' },
  });
  if (cookie) response.headers.append('set-cookie', cookie);
  return response;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export function authRoutes(env: Env, logger: AppLogger) {
  const config = resolveSsoConfig(env);
  const db = () => getDatabase();

  return new Elysia({ name: 'auth', prefix: '/api/auth', tags: ['auth'] })
    .get('/sso/status', () => jsonResponse({ configured: Boolean(config) }))
    .get('/sso/login', async ({ request }) => {
      if (!config) {
        return jsonResponse({ error: 'sso_not_configured' }, 503);
      }

      const url = new URL(request.url);
      const silent = url.searchParams.get('prompt') === 'none';
      const tx = createAuthTransaction(url.searchParams.get('redirectTo'), { silent });

      try {
        const discovery = await getDiscovery(config);
        const authorizeUrl = buildAuthorizeUrl(config, discovery, tx, {
          ...(silent ? { prompt: 'none' } : {}),
        });

        return new Response(null, {
          status: 303,
          headers: {
            location: authorizeUrl,
            'cache-control': 'no-store',
            'set-cookie': serializeCookie(TX_COOKIE, sealTransaction(tx, config.clientSecret), {
              maxAge: 600,
              secure: config.secureCookies,
              path: '/api/auth',
            }),
          },
        });
      } catch (error) {
        logger.warn({ err: error }, 'sso login redirect failed');
        return errorRedirect(config, 'sso_unreachable');
      }
    })
    .get('/sso/callback', async ({ request }) => {
      if (!config) {
        return jsonResponse({ error: 'sso_not_configured' }, 503);
      }

      const clearTxCookie = serializeCookie(TX_COOKIE, '', {
        maxAge: 0,
        secure: config.secureCookies,
        path: '/api/auth',
      });
      const txCookie = readCookie(request, TX_COOKIE);
      const tx = txCookie ? openTransaction(txCookie, config.clientSecret) : null;
      if (!tx) return errorRedirect(config, 'invalid_state', clearTxCookie);
      const silent = tx.silent;

      const url = new URL(request.url);
      const state = url.searchParams.get('state');
      if (!state || !timingSafeEqualStrings(state, tx.state)) {
        return errorRedirect(config, 'invalid_state', clearTxCookie, silent);
      }

      if (url.searchParams.get('iss') !== config.issuer) {
        return errorRedirect(config, 'invalid_issuer', clearTxCookie, silent);
      }

      const oauthError = url.searchParams.get('error');
      if (oauthError) {
        return errorRedirect(config, oauthError, clearTxCookie, silent);
      }

      const code = url.searchParams.get('code');
      if (!code) return errorRedirect(config, 'missing_code', clearTxCookie, silent);

      try {
        const discovery = await getDiscovery(config);
        const tokens = await exchangeAuthorizationCode(config, discovery, code, tx.verifier);
        const claims = await verifyIdToken(config, discovery, tokens.id_token, tx.nonce);
        const userinfo = await fetchUserInfo(config, discovery, tokens.access_token);

        if (userinfo.sub !== claims.sub) {
          throw new AuthFlowError('subject_mismatch', 'Sub pada ID token dan UserInfo berbeda.');
        }

        const user = await resolveAppUser(db(), {
          sub: claims.sub as string,
          email: userinfo.email,
          emailVerified: userinfo.email_verified,
          name: userinfo.name,
          role: claims.role ?? userinfo.role,
        });

        const idTokenTtl =
          typeof claims.exp === 'number'
            ? Math.max(60, claims.exp - Math.floor(Date.now() / 1000))
            : config.sessionTtlSeconds;
        const ttlSeconds = Math.min(config.sessionTtlSeconds, idTokenTtl);

        const { token } = await createSession(db(), {
          userId: user.id,
          idToken: tokens.id_token,
          accessToken: tokens.access_token,
          accessTokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
          refreshToken: tokens.refresh_token ?? null,
          ttlSeconds,
        });

        await writeAudit(db(), logger, {
          request,
          requestId: getRequestId(request),
          action: 'auth.login',
          entity: 'user',
          entityId: user.id,
          actor: { id: user.id, name: user.name },
          after: { email: user.email },
        });

        const response = new Response(null, {
          status: 303,
          headers: { location: tx.returnTo, 'cache-control': 'no-store' },
        });
        response.headers.append('set-cookie', clearTxCookie);
        response.headers.append(
          'set-cookie',
          serializeCookie(SESSION_COOKIE, token, {
            maxAge: ttlSeconds,
            secure: config.secureCookies,
          }),
        );
        return response;
      } catch (error) {
        const flowCode = error instanceof AuthFlowError ? error.code : 'sso_callback_failed';
        logger.warn({ err: error, code: flowCode }, 'sso callback failed');
        return errorRedirect(config, flowCode, clearTxCookie, silent);
      }
    })
    .get('/get-session', async ({ request }) => {
      const token = readCookie(request, SESSION_COOKIE);
      if (!token) return jsonResponse({ user: null });

      const session = await findSession(db(), token);
      if (!session || session.expiresAt.getTime() <= Date.now()) {
        return jsonResponse({ user: null });
      }
      if (session.user.profile?.status === 'SUSPENDED') {
        return jsonResponse({ user: null });
      }

      await maybeRefreshSession(db(), config, session, logger);

      return jsonResponse({ user: toSessionUser(session.user) });
    })
    .post('/sign-out', async ({ request }) => {
      const token = readCookie(request, SESSION_COOKIE);
      let idToken: string | null = null;
      let signedOut: { id: string; name: string } | null = null;

      if (token) {
        try {
          const session = await findSession(db(), token);
          if (session) {
            idToken = session.idToken;
            signedOut = { id: session.user.id, name: session.user.name };
            await db().userSession.deleteMany({ where: { id: session.id } });
          }
        } catch (error) {
          logger.warn({ err: error }, 'local session cleanup failed');
        }
      }

      if (signedOut) {
        try {
          await writeAudit(db(), logger, {
            request,
            requestId: getRequestId(request),
            action: 'auth.logout',
            entity: 'user',
            entityId: signedOut.id,
            actor: signedOut,
          });
        } catch {
          // Database dapat tidak tersedia saat sign-out; jangan blokir logout.
        }
      }

      let redirectTo = '/login';
      if (config && idToken) {
        const endpoint = await getEndSessionEndpoint(config);
        redirectTo = buildEndSessionUrl(endpoint, config, idToken);
      }

      const response = jsonResponse({ redirect_to: redirectTo });
      response.headers.append(
        'set-cookie',
        serializeCookie(SESSION_COOKIE, '', {
          maxAge: 0,
          secure: config?.secureCookies ?? false,
        }),
      );
      return response;
    });
}
