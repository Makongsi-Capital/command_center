import { createHmac, timingSafeEqual } from 'node:crypto';
import { randomToken } from './pkce';

const TX_TTL_SECONDS = 600;

export interface AuthTransaction {
  state: string;
  nonce: string;
  verifier: string;
  returnTo: string;
  exp: number;
  /** True when the flow was started with `prompt=none` (silent re-auth). */
  silent: boolean;
}

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function sanitizeReturnTo(value: string | null | undefined): string {
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  if (hasControlCharacters(value)) return '/';
  return value;
}

export function createAuthTransaction(
  returnTo?: string | null,
  options: { silent?: boolean } = {},
): AuthTransaction {
  return {
    state: randomToken(24),
    nonce: randomToken(24),
    verifier: randomToken(32),
    returnTo: sanitizeReturnTo(returnTo),
    exp: Math.floor(Date.now() / 1000) + TX_TTL_SECONDS,
    silent: options.silent === true,
  };
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function sealTransaction(tx: AuthTransaction, secret: string): string {
  const body = Buffer.from(JSON.stringify(tx)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function openTransaction(
  value: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): AuthTransaction | null {
  const parts = value.split('.');
  if (parts.length !== 2) return null;

  const [body, signature] = parts;
  if (!body || !signature) return null;

  const expected = sign(body, secret);
  if (!timingSafeEqualStrings(signature, expected)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8'),
    ) as Partial<AuthTransaction>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.verifier !== 'string' ||
      typeof parsed.returnTo !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSeconds ||
      (parsed.silent !== undefined && typeof parsed.silent !== 'boolean')
    ) {
      return null;
    }

    return {
      state: parsed.state,
      nonce: parsed.nonce,
      verifier: parsed.verifier,
      returnTo: sanitizeReturnTo(parsed.returnTo),
      exp: parsed.exp,
      silent: parsed.silent === true,
    };
  } catch {
    return null;
  }
}

export function timingSafeEqualStrings(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
