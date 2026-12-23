import type { Env } from '../../env';

export const SSO_SCOPES = 'openid profile email offline_access role';

export interface SsoConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  audience: string;
  postLogoutRedirectUri: string;
  sessionTtlSeconds: number;
  secureCookies: boolean;
  /** Public admin origin; used for local error redirects. */
  adminOrigin: string;
}

export function resolveSsoConfig(env: Env): SsoConfig | null {
  const { SSO_ISSUER, SSO_CLIENT_ID, SSO_CLIENT_SECRET, SSO_REDIRECT_URI, SSO_AUDIENCE } = env;

  if (!SSO_ISSUER || !SSO_CLIENT_ID || !SSO_CLIENT_SECRET || !SSO_REDIRECT_URI || !SSO_AUDIENCE) {
    return null;
  }

  const redirect = new URL(SSO_REDIRECT_URI);

  return {
    issuer: SSO_ISSUER.replace(/\/+$/, ''),
    clientId: SSO_CLIENT_ID,
    clientSecret: SSO_CLIENT_SECRET,
    redirectUri: SSO_REDIRECT_URI,
    audience: SSO_AUDIENCE.replace(/\/+$/, ''),
    postLogoutRedirectUri: env.SSO_POST_LOGOUT_REDIRECT_URI ?? `${redirect.origin}/login`,
    sessionTtlSeconds: env.AUTH_SESSION_TTL_SECONDS,
    secureCookies: redirect.protocol === 'https:',
    adminOrigin: redirect.origin,
  };
}
