import { apiBaseUrl } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, fetch, url }) => {
  let redirectTo = '/login';

  try {
    const response = await fetch(new URL('/api/auth/sign-out', apiBaseUrl()), {
      method: 'POST',
      headers: {
        accept: 'application/json',
        cookie: request.headers.get('cookie') ?? '',
      },
    });

    if (response.ok) {
      const body = (await response.json()) as { redirect_to?: string };
      if (body.redirect_to) redirectTo = body.redirect_to;
    }
  } catch {
    // Tetap keluarkan pengguna secara lokal walau cc-api/SSO tidak dapat dihubungi.
  }

  const secure = url.protocol === 'https:' ? '; Secure' : '';
  const response = new Response(null, {
    status: 303,
    headers: { location: redirectTo, 'cache-control': 'no-store' },
  });
  response.headers.append(
    'set-cookie',
    `cc_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`,
  );
  response.headers.append(
    'set-cookie',
    `cc_sso_tx=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax${secure}`,
  );
  return response;
};
