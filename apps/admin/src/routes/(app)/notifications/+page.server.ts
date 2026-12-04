import { fetchOrDemo } from '#lib/server/api.ts';
import { demoNotifications } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const notifications = await fetchOrDemo(event, '/v1/notifications', () => demoNotifications);
  return { notifications };
};
