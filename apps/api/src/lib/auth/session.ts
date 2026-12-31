import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseClient } from '@cc/db';

export const SESSION_COOKIE = 'cc_session';
export const TX_COOKIE = 'cc_sso_tx';

export function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!name) continue;
    cookies[name] = decodeURIComponent(value);
  }
  return cookies;
}

export function readCookie(request: Request, name: string): string | undefined {
  return parseCookies(request.headers.get('cookie'))[name];
}

export function serializeCookie(
  name: string,
  value: string,
  options: { maxAge: number; secure: boolean; path?: string },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? '/'}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${options.maxAge}`,
  ];
  if (options.maxAge <= 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(
  db: DatabaseClient,
  input: {
    userId: string;
    idToken: string | null;
    accessToken?: string | null;
    accessTokenExpiresAt?: Date | null;
    refreshToken?: string | null;
    ttlSeconds: number;
  },
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);

  await db.userSession.create({
    data: {
      userId: input.userId,
      tokenHash: hashSessionToken(token),
      idToken: input.idToken,
      accessToken: input.accessToken ?? null,
      accessTokenExpiresAt: input.accessTokenExpiresAt ?? null,
      refreshToken: input.refreshToken ?? null,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function findSession(db: DatabaseClient, token: string) {
  return db.userSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      user: {
        include: {
          profile: true,
          unitRoles: {
            include: {
              role: { include: { permissions: { include: { permission: true } } } },
              unit: true,
            },
          },
        },
      },
    },
  });
}

export async function deleteSessionsForToken(db: DatabaseClient, token: string): Promise<void> {
  await db.userSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
}
