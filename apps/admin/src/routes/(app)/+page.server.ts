import { fetchOrDemo } from '#lib/server/api.ts';
import { demoRequests, demoSummary } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const [summary, requests] = await Promise.all([
    fetchOrDemo(event, '/v1/group/summary', () => demoSummary),
    fetchOrDemo(event, '/v1/requests', () => demoRequests),
  ]);

  return { summary, requests };
};
