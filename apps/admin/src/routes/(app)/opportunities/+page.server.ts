import { fetchOrDemo } from '#lib/server/api.ts';
import { demoOpportunities } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const opportunities = await fetchOrDemo(event, '/v1/opportunities', () => demoOpportunities);
  return { opportunities };
};
