import type { RequestEvent } from '@sveltejs/kit';
import type { ApiResult } from '#lib/types.ts';
import { apiBaseUrl, isDemoMode } from './session';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface Envelope<T> {
  data?: T;
  meta?: { request_id?: string };
}

const cookieHeader = (event: RequestEvent): HeadersInit => {
  const cookie = event.request.headers.get('cookie');
  const requestId = event.locals.requestId;
  return {
    accept: 'application/json',
    ...(cookie ? { cookie } : {}),
    ...(requestId ? { 'x-request-id': requestId } : {}),
  };
};

export async function apiGet<T>(event: RequestEvent, path: string): Promise<T> {
  const response = await event.fetch(new URL(path, apiBaseUrl()), {
    headers: cookieHeader(event),
  });

  if (!response.ok) {
    throw new ApiError(response.status, `GET ${path} gagal (${response.status})`);
  }

  const body = (await response.json()) as Envelope<T> | T;
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as Envelope<T>).data as T;
  }
  return body as T;
}

export async function apiPost<T>(
  event: RequestEvent,
  path: string,
  payload?: unknown,
): Promise<T | null> {
  const response = await event.fetch(new URL(path, apiBaseUrl()), {
    method: 'POST',
    headers: { ...cookieHeader(event), 'content-type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new ApiError(response.status, `POST ${path} gagal (${response.status})`);
  }

  if (response.status === 204) return null;

  const body = (await response.json()) as Envelope<T> | T;
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as Envelope<T>).data as T;
  }
  return body as T;
}

/**
 * Mengambil data dari cc-api. Saat `USE_DEMO_DATA=true`, dataset demo dipakai
 * tanpa memanggil API. Bila demo dimatikan, kegagalan API dibiarkan naik agar
 * halaman menampilkan error yang sebenarnya (bukan data contoh).
 */
export async function fetchOrDemo<T>(
  event: RequestEvent,
  path: string,
  demo: () => T,
): Promise<ApiResult<T>> {
  if (isDemoMode()) {
    return { data: demo(), demo: true, error: null };
  }

  return { data: await apiGet<T>(event, path), demo: false, error: null };
}
