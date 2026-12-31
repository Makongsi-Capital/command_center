import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { SSO_SCOPES, type SsoConfig } from './config';
import { createPkceChallenge, randomToken } from './pkce';
import { timingSafeEqualStrings, type AuthTransaction } from './tx';

export interface OidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint: string;
  end_session_endpoint?: string;
}

export interface TokenResponse {
  access_token: string;
  id_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

export interface RefreshTokenResponse {
  access_token: string;
  id_token?: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

export interface IdTokenClaims extends JWTPayload {
  sub?: string;
  nonce?: string;
  role?: unknown;
}

export interface SsoUserInfo {
  sub: string;
  name?: string;
  email?: string;
  email_verified?: boolean;
  role?: unknown;
}

const DISCOVERY_TTL_MS = 60 * 60 * 1000;
const discoveryCache = new Map<string, { expiresAt: number; value: OidcDiscovery }>();
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Test helper: clears cached discovery metadata and JWKS clients. */
export function resetOidcCache(): void {
  discoveryCache.clear();
  jwksCache.clear();
}

export async function getDiscovery(config: SsoConfig): Promise<OidcDiscovery> {
  const cached = discoveryCache.get(config.issuer);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const response = await fetch(`${config.issuer}/.well-known/openid-configuration`, {
    headers: { accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`SSO discovery gagal (${response.status}).`);
  }

  const value = (await response.json()) as Partial<OidcDiscovery>;
  if (
    typeof value.authorization_endpoint !== 'string' ||
    typeof value.token_endpoint !== 'string' ||
    typeof value.jwks_uri !== 'string' ||
    typeof value.userinfo_endpoint !== 'string' ||
    value.issuer !== config.issuer
  ) {
    throw new Error('Metadata discovery SSO tidak lengkap atau issuer tidak cocok.');
  }

  const discovery = value as OidcDiscovery;
  discoveryCache.set(config.issuer, {
    expiresAt: Date.now() + DISCOVERY_TTL_MS,
    value: discovery,
  });
  return discovery;
}

function getJwks(uri: string): ReturnType<typeof createRemoteJWKSet> {
  let jwks = jwksCache.get(uri);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(uri));
    jwksCache.set(uri, jwks);
  }
  return jwks;
}

export function buildAuthorizeUrl(
  config: SsoConfig,
  discovery: OidcDiscovery,
  tx: AuthTransaction,
  options: { prompt?: string } = {},
): string {
  const url = new URL(discovery.authorization_endpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', SSO_SCOPES);
  url.searchParams.set('state', tx.state);
  url.searchParams.set('code_challenge', createPkceChallenge(tx.verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('resource', config.audience);
  url.searchParams.set('nonce', tx.nonce);
  if (options.prompt) url.searchParams.set('prompt', options.prompt);
  return url.toString();
}

export async function exchangeAuthorizationCode(
  config: SsoConfig,
  discovery: OidcDiscovery,
  code: string,
  verifier: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    code_verifier: verifier,
    resource: config.audience,
  });
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');

  const response = await fetch(discovery.token_endpoint, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      authorization: `Basic ${basic}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errorBody = (await response.json()) as { error?: string };
      detail = errorBody.error ? `: ${errorBody.error}` : '';
    } catch {
      // Respons error bukan JSON; cukup status.
    }
    throw new Error(`Penukaran kode SSO gagal (${response.status})${detail}.`);
  }

  const tokens = (await response.json()) as Partial<TokenResponse>;
  if (typeof tokens.access_token !== 'string' || typeof tokens.id_token !== 'string') {
    throw new Error('Respons token SSO tidak lengkap.');
  }

  return tokens as TokenResponse;
}

export async function refreshAccessToken(
  config: SsoConfig,
  discovery: OidcDiscovery,
  refreshToken: string,
): Promise<RefreshTokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    resource: config.audience,
  });
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');

  const response = await fetch(discovery.token_endpoint, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      authorization: `Basic ${basic}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errorBody = (await response.json()) as { error?: string };
      detail = errorBody.error ? `: ${errorBody.error}` : '';
    } catch {
      // Respons error bukan JSON; cukup status.
    }
    throw new Error(`Refresh token SSO gagal (${response.status})${detail}.`);
  }

  const tokens = (await response.json()) as Partial<RefreshTokenResponse>;
  if (typeof tokens.access_token !== 'string') {
    throw new Error('Respons refresh SSO tidak memuat access_token.');
  }

  return tokens as RefreshTokenResponse;
}

export async function verifyIdToken(
  config: SsoConfig,
  discovery: OidcDiscovery,
  idToken: string,
  nonce: string,
): Promise<IdTokenClaims> {
  const { payload } = await jwtVerify(idToken, getJwks(discovery.jwks_uri), {
    issuer: config.issuer,
    audience: config.clientId,
  });

  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('ID token tidak memuat sub.');
  }
  if (typeof payload.nonce !== 'string' || !timingSafeEqualStrings(payload.nonce, nonce)) {
    throw new Error('Nonce ID token tidak cocok.');
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.iat === 'number' && payload.iat > now + 60) {
    throw new Error('iat ID token berada di masa depan.');
  }

  return payload as IdTokenClaims;
}

export async function verifyAccessToken(
  config: SsoConfig,
  accessToken: string,
): Promise<JWTPayload> {
  const discovery = await getDiscovery(config);
  const { payload } = await jwtVerify(accessToken, getJwks(discovery.jwks_uri), {
    issuer: config.issuer,
    audience: config.audience,
    typ: 'at+jwt',
    requiredClaims: ['azp'],
  });
  return payload;
}

export async function fetchUserInfo(
  config: SsoConfig,
  discovery: OidcDiscovery,
  accessToken: string,
): Promise<SsoUserInfo> {
  const response = await fetch(discovery.userinfo_endpoint, {
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`UserInfo SSO gagal (${response.status}) untuk issuer ${config.issuer}.`);
  }

  const profile = (await response.json()) as Partial<SsoUserInfo>;
  if (typeof profile.sub !== 'string' || profile.sub.length === 0) {
    throw new Error('UserInfo SSO tidak memuat sub.');
  }

  return profile as SsoUserInfo;
}

export async function getEndSessionEndpoint(config: SsoConfig): Promise<string> {
  try {
    const discovery = await getDiscovery(config);
    if (discovery.end_session_endpoint) return discovery.end_session_endpoint;
  } catch {
    // Saat SSO tidak dapat dihubungi, logout lokal tetap harus berjalan.
  }
  return `${config.issuer}/oauth2/end-session`;
}

export function buildEndSessionUrl(
  endpoint: string,
  config: SsoConfig,
  idToken: string | null,
): string {
  const url = new URL(endpoint);
  if (idToken) url.searchParams.set('id_token_hint', idToken);
  url.searchParams.set('post_logout_redirect_uri', config.postLogoutRedirectUri);
  url.searchParams.set('state', randomToken(24));
  return url.toString();
}
