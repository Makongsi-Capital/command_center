import { fetchOrDemo } from '#lib/server/api.ts';
import { demoKpiDefinitions } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const definitions = await fetchOrDemo(event, '/v1/kpi-definitions', () => demoKpiDefinitions);
  return { definitions };
};
