import { fetchOrDemo } from '$lib/server/api';
import { demoKpiDefinitions } from '$lib/server/demo';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const definitions = await fetchOrDemo(event, '/v1/kpi-definitions', () => demoKpiDefinitions);
  return { definitions };
};
