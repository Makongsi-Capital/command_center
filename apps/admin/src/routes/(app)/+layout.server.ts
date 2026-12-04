import { redirect } from '@sveltejs/kit';
import { demoNotifications, demoRequests } from '#lib/server/demo.ts';
import { USE_DEMO_DATA } from '$app/env/private';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => {
  if (!locals.user) {
    redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
  }

  const demoMode = USE_DEMO_DATA;

  return {
    user: locals.user,
    demoMode,
    notificationCount: demoMode
      ? demoNotifications.filter((notification) => !notification.read_at).length
      : 0,
    requestCount: demoMode
      ? demoRequests.filter((request) => !['CLOSED', 'REJECTED'].includes(request.status)).length
      : 0,
  };
};
