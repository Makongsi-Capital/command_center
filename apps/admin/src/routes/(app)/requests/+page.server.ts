import { fetchOrDemo } from '#lib/server/api.ts';
import { demoRequests } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const requests = await fetchOrDemo(event, '/v1/requests', () => demoRequests);
  return { requests };
};
