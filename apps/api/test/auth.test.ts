import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { resolveSsoConfig } from '../src/lib/auth/config';
import {
  buildAuthorizeUrl,
  exchangeAuthorizationCode,
  fetchUserInfo,
  getDiscovery,
  resetOidcCache,
  verifyIdToken,
} from '../src/lib/auth/oidc';
import { mapSsoRole } from '../src/lib/auth/roles';
import {
  createAuthTransaction,
  openTransaction,
  sealTransaction,
  sanitizeReturnTo,
} from '../src/lib/auth/tx';
import { createLogger } from '../src/lib/logger';

const CLIENT_ID = 'client-1';
const CLIENT_SECRET = 'secret-1';
const REDIRECT_URI = 'http://localhost:5173/api/auth/sso/callback';
const AUDIENCE = 'http://localhost:5173';

let server: ReturnType<typeof Bun.serve>;
let issuer: string;
let privateKey: CryptoKey;
let publicJwk: Record<string, unknown>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeAll(async () => {
  const keyPair = await generateKeyPair('EdDSA');
  privateKey = keyPair.privateKey as CryptoKey;
  publicJwk = {
    ...(await exportJWK(keyPair.publicKey)),
    kid: 'test-key',
    alg: 'EdDSA',
    use: 'sig',
  };

  server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      const base = `http://127.0.0.1:${server.port}`;

      if (url.pathname === '/api/auth/.well-known/openid-configuration') {
        return json({
          issuer: `${base}/api/auth`,
          authorization_endpoint: `${base}/api/auth/oauth2/authorize`,
          token_endpoint: `${base}/api/auth/oauth2/token`,
          jwks_uri: `${base}/api/auth/jwks`,
          userinfo_endpoint: `${base}/api/auth/oauth2/userinfo`,
          end_session_endpoint: `${base}/api/auth/oauth2/end-session`,
        });
      }

      if (url.pathname === '/api/auth/jwks') {
        return json({ keys: [publicJwk] });
      }

      if (url.pathname === '/api/auth/oauth2/token' && request.method === 'POST') {
        const expectedAuth = `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`;
        if (request.headers.get('authorization') !== expectedAuth) {
          return json({ error: 'invalid_client' }, 401);
        }

        const body = new URLSearchParams(await request.text());
        if (
          body.get('grant_type') !== 'authorization_code' ||
          body.get('code') !== 'good-code' ||
          body.get('redirect_uri') !== REDIRECT_URI ||
          body.get('resource') !== AUDIENCE ||
          !body.get('code_verifier')
        ) {
          return json({ error: 'invalid_grant' }, 400);
        }

        const idToken = await new SignJWT({
          sub: 'sub-123',
          nonce: 'nonce-1',
          role: 'admin',
        })
          .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
          .setIssuer(`${base}/api/auth`)
          .setAudience(CLIENT_ID)
          .setIssuedAt()
          .setExpirationTime('10m')
          .sign(privateKey);

        return json({
          access_token: 'access-123',
          id_token: idToken,
          refresh_token: 'refresh-123',
          token_type: 'Bearer',
          expires_in: 900,
          scope: 'openid profile email role',
        });
      }

      if (url.pathname === '/api/auth/oauth2/userinfo') {
        if (request.headers.get('authorization') !== 'Bearer access-123') {
          return json({ error: 'invalid_token' }, 401);
        }
        return json({
          sub: 'sub-123',
          name: 'Alice',
          email: 'alice@mawgroup.co.id',
          email_verified: false,
          role: 'admin',
        });
      }

      return json({ error: 'not_found' }, 404);
    },
  });

  issuer = `http://127.0.0.1:${server.port}/api/auth`;
});

afterAll(() => {
  resetOidcCache();
  server.stop(true);
});

function testEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    SSO_ISSUER: issuer,
    SSO_CLIENT_ID: CLIENT_ID,
    SSO_CLIENT_SECRET: CLIENT_SECRET,
    SSO_REDIRECT_URI: REDIRECT_URI,
    SSO_AUDIENCE: AUDIENCE,
    SSO_POST_LOGOUT_REDIRECT_URI: 'http://localhost:5173/login',
  });
}

describe('SSO helpers', () => {
  it('sanitises return paths to local paths only', () => {
    expect(sanitizeReturnTo('/units?tab=1')).toBe('/units?tab=1');
    expect(sanitizeReturnTo('https://evil.example')).toBe('/');
    expect(sanitizeReturnTo('//evil.example')).toBe('/');
    expect(sanitizeReturnTo('/\\evil.example')).toBe('/');
    expect(sanitizeReturnTo('/bad\npath')).toBe('/');
  });

  it('seals and verifies auth transactions', () => {
    const tx = createAuthTransaction('/kpi');
    const sealed = sealTransaction(tx, CLIENT_SECRET);

    expect(openTransaction(sealed, CLIENT_SECRET)).toEqual(tx);
    expect(openTransaction(sealed, 'wrong-secret')).toBeNull();
    expect(openTransaction(`${sealed.slice(0, -1)}x`, CLIENT_SECRET)).toBeNull();
    expect(openTransaction(sealed, CLIENT_SECRET, tx.exp + 1)).toBeNull();
  });

  it('maps SSO roles to the local vocabulary and fails closed', () => {
    expect(mapSsoRole('superadmin')).toBe('system_admin');
    expect(mapSsoRole('admin')).toBe('system_admin');
    expect(mapSsoRole('user')).toBe('read_only');
    expect(mapSsoRole('board')).toBe('board');
    expect(mapSsoRole('guest')).toBeNull();
    expect(mapSsoRole('root')).toBeNull();
    expect(mapSsoRole(undefined)).toBeNull();
  });

  it('discovers endpoints and builds an authorize URL with PKCE', async () => {
    const config = resolveSsoConfig(testEnv());
    if (!config) throw new Error('sso config missing');

    const discovery = await getDiscovery(config);
    expect(discovery.token_endpoint).toBe(`${issuer}/oauth2/token`);

    const tx = createAuthTransaction('/units');
    const url = new URL(buildAuthorizeUrl(config, discovery, tx));

    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe(CLIENT_ID);
    expect(url.searchParams.get('redirect_uri')).toBe(REDIRECT_URI);
    expect(url.searchParams.get('resource')).toBe(AUDIENCE);
    expect(url.searchParams.get('state')).toBe(tx.state);
    expect(url.searchParams.get('nonce')).toBe(tx.nonce);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')?.length).toBeGreaterThan(20);
    expect(url.searchParams.get('scope')).toContain('role');
  });

  it('exchanges a code and verifies the ID token and UserInfo', async () => {
    const config = resolveSsoConfig(testEnv());
    if (!config) throw new Error('sso config missing');

    const discovery = await getDiscovery(config);
    const tokens = await exchangeAuthorizationCode(config, discovery, 'good-code', 'verifier-1');
    const claims = await verifyIdToken(config, discovery, tokens.id_token, 'nonce-1');

    expect(claims.sub).toBe('sub-123');
    expect(claims.role).toBe('admin');
    await expect(
      verifyIdToken(config, discovery, tokens.id_token, 'other-nonce'),
    ).rejects.toThrow();

    const profile = await fetchUserInfo(config, discovery, tokens.access_token);
    expect(profile).toMatchObject({ sub: 'sub-123', email: 'alice@mawgroup.co.id', name: 'Alice' });
  });
});

describe('SSO auth routes', () => {
  it('redirects to the SSO authorize endpoint and sets a transaction cookie', async () => {
    const env = testEnv();
    const app = createApp({ env, logger: createLogger(env) });

    const response = await app.handle(
      new Request('http://localhost/api/auth/sso/login?redirectTo=/units'),
    );

    expect(response.status).toBe(303);
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.pathname).toBe('/api/auth/oauth2/authorize');

    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('cc_sso_tx=');
    expect(cookie).toContain('HttpOnly');

    const value = decodeURIComponent(cookie.split(';')[0]?.split('=')[1] ?? '');
    const tx = openTransaction(value, CLIENT_SECRET);
    expect(tx?.returnTo).toBe('/units');
    expect(tx?.state).toBe(location.searchParams.get('state') ?? undefined);
  });

  it('returns a null session without a cookie and handles local sign-out', async () => {
    const env = testEnv();
    const app = createApp({ env, logger: createLogger(env) });

    const sessionResponse = await app.handle(new Request('http://localhost/api/auth/get-session'));
    expect(sessionResponse.status).toBe(200);
    expect(await sessionResponse.json()).toEqual({ user: null });

    const signOutResponse = await app.handle(
      new Request('http://localhost/api/auth/sign-out', { method: 'POST' }),
    );
    expect(signOutResponse.status).toBe(200);
    expect(await signOutResponse.json()).toEqual({ redirect_to: '/login' });
    expect(signOutResponse.headers.get('set-cookie')).toContain('cc_session=');
  });

  it('rejects callbacks without a valid transaction cookie', async () => {
    const env = testEnv();
    const app = createApp({ env, logger: createLogger(env) });

    const response = await app.handle(
      new Request('http://localhost/api/auth/sso/callback?code=x&state=y&iss=nope'),
    );

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(
      'http://localhost:5173/login?sso_error=invalid_state',
    );
  });

  it('guards data routes once SSO is configured but keeps health public', async () => {
    const env = testEnv();
    const app = createApp({ env, logger: createLogger(env) });

    const guarded = await app.handle(new Request('http://localhost/v1/units'));
    expect(guarded.status).toBe(401);
    expect(((await guarded.json()) as { code: string }).code).toBe('UNAUTHENTICATED');

    const health = await app.handle(new Request('http://localhost/v1/health'));
    expect(health.status).toBe(200);
  });
});
