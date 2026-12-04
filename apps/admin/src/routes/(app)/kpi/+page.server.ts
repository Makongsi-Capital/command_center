import { fetchOrDemo } from '#lib/server/api.ts';
import { demoKpiDefinitions, demoKpiScores } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const [definitions, scores] = await Promise.all([
    fetchOrDemo(event, '/v1/kpi-definitions', () => demoKpiDefinitions),
    fetchOrDemo(event, '/v1/kpi-actuals', () => demoKpiScores),
  ]);

  return { definitions, scores };
};
