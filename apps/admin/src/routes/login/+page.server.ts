import { redirect } from '@sveltejs/kit';
import { isDemoMode } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
  const redirectTo = url.searchParams.get('redirectTo') ?? '/';

  if (locals.user) {
    redirect(303, redirectTo);
  }

  return { redirectTo, demoMode: isDemoMode() };
};
