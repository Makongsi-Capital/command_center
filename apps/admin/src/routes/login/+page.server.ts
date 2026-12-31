import { redirect } from '@sveltejs/kit';
import { apiBaseUrl, isDemoMode } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

const SILENT_ERRORS = new Set(['login_required', 'consent_required', 'interaction_required']);

async function isSsoConfigured(fetchFn: typeof fetch): Promise<boolean> {
  if (isDemoMode()) return false;

  try {
    const response = await fetchFn(new URL('/api/auth/sso/status', apiBaseUrl()), {
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { configured?: boolean };
    return body.configured === true;
  } catch {
    return false;
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_state: 'Permintaan masuk SSO kedaluwarsa atau tidak valid. Silakan coba lagi.',
  invalid_issuer: 'Respons SSO berasal dari issuer yang tidak dikenali.',
  missing_code: 'SSO tidak mengirim kode otorisasi.',
  sso_unreachable: 'Layanan SSO tidak dapat dihubungi. Coba lagi beberapa saat lagi.',
  login_required: 'Sesi SSO tidak ditemukan. Silakan masuk melalui SSO.',
  consent_required: 'Aplikasi memerlukan persetujuan akses SSO.',
  interaction_required: 'Akun SSO Anda belum diizinkan mengakses Command Center.',
  role_not_allowed: 'Role SSO Anda tidak dikenali oleh Command Center.',
  account_suspended: 'Akun Command Center Anda sedang ditangguhkan.',
  account_conflict: 'Akun dengan email ini sudah tertaut ke identitas SSO lain.',
  email_missing: 'SSO tidak mengirim alamat email pengguna.',
  role_not_configured: 'Role Command Center belum dikonfigurasi di database.',
  subject_mismatch: 'Identitas dari SSO tidak konsisten. Silakan coba lagi.',
  sso_callback_failed: 'Login SSO gagal diproses. Silakan coba lagi.',
};

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function sanitizeRedirect(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/';
  }
  if (hasControlCharacters(value)) return '/';
  return value;
}

export const load: PageServerLoad = async ({ locals, url, fetch }) => {
  const redirectTo = sanitizeRedirect(url.searchParams.get('redirectTo'));

  if (locals.user) {
    redirect(303, redirectTo);
  }

  const silentAttempted = url.searchParams.get('silent') === '1';

  if (!silentAttempted && (await isSsoConfigured(fetch))) {
    redirect(
      303,
      `/api/auth/sso/login?redirectTo=${encodeURIComponent(redirectTo)}&prompt=none&silent=1`,
    );
  }

  const errorCode = url.searchParams.get('sso_error');
  const suppressed = silentAttempted && errorCode !== null && SILENT_ERRORS.has(errorCode);

  return {
    redirectTo,
    demoMode: isDemoMode(),
    loginHref: `/api/auth/sso/login?redirectTo=${encodeURIComponent(redirectTo)}`,
    error:
      errorCode && !suppressed
        ? (ERROR_MESSAGES[errorCode] ?? `Masuk lewat SSO gagal (${errorCode}).`)
        : null,
  };
};
