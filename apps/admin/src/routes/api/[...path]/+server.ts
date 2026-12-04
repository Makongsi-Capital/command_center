import { apiBaseUrl } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

// Proxy tipis ke cc-api agar cookie sesi Better Auth tetap berada di origin admin.
const forward: RequestHandler = async ({ request, params, url, fetch }) => {
  const target = new URL(`/api/${params.path ?? ''}`, apiBaseUrl());
  target.search = url.search;

  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', url.protocol.replace(':', ''));

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = await request.arrayBuffer();
  }

  const response = await fetch(target, init);
  const responseHeaders = new Headers();

  for (const [key, value] of response.headers) {
    if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(key)) {
      responseHeaders.set(key, value);
    }
  }

  // Header multi-cookie harus dipertahankan terpisah (sesi + cache Better Auth).
  const setCookies = response.headers.getSetCookie?.() ?? [];
  if (setCookies.length > 0) {
    responseHeaders.delete('set-cookie');
    for (const cookie of setCookies) {
      responseHeaders.append('set-cookie', cookie);
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
};

export const fallback = forward;
