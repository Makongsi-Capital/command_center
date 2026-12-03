import { fetchOrDemo } from '$lib/server/api';
import { demoRequests } from '$lib/server/demo';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const requests = await fetchOrDemo(event, '/v1/requests', () => demoRequests);
  return { requests };
};
