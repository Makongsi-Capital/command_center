import type { RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { SessionUser } from '$lib/types';

export const demoUser: SessionUser = {
  id: 'demo-board-01',
  name: 'Rahmat Hidayat',
  email: 'direksi@mawgroup.co.id',
  roles: ['board', 'system_admin'],
  units: ['GROUP'],
};

export const apiBaseUrl = (): string => env.API_INTERNAL_URL ?? 'http://localhost:3000';

export const isDemoMode = (): boolean => env.USE_DEMO_DATA === 'true';

export const isAuthBypassEnabled = (): boolean => env.DEV_AUTH_BYPASS === 'true';

interface BetterAuthSession {
  user?: {
    id?: string;
    name?: string;
    email?: string;
    roles?: string[];
    units?: string[];
  };
  data?: {
    user?: {
      id?: string;
      name?: string;
      email?: string;
      roles?: string[];
      units?: string[];
    };
  };
}

/**
 * Membaca sesi Better Auth melalui cc-api. Saat API belum tersedia,
 * sesi demo dipakai hanya jika DEV_AUTH_BYPASS=true.
 */
export async function getSessionUser(event: RequestEvent): Promise<SessionUser | null> {
  const cookie = event.request.headers.get('cookie');

  if (cookie) {
    try {
      const response = await event.fetch(new URL('/api/auth/get-session', apiBaseUrl()), {
        headers: { cookie, accept: 'application/json' },
      });

      if (response.ok) {
        const body = (await response.json()) as BetterAuthSession;
        const user = body.user ?? body.data?.user;

        if (user?.id) {
          return {
            id: user.id,
            name: user.name ?? user.email ?? 'Pengguna',
            email: user.email ?? '',
            roles: user.roles ?? ['read_only'],
            units: user.units ?? [],
          };
        }
      }
    } catch {
      // cc-api belum berjalan; lanjut ke fallback demo di bawah.
    }
  }

  if (cookie?.includes('cc_demo_signed_out=1')) {
    return null;
  }

  return isAuthBypassEnabled() ? demoUser : null;
}
