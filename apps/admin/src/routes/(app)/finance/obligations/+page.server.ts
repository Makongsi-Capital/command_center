import { fetchOrDemo } from '#lib/server/api.ts';
import { demoObligations } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const obligations = await fetchOrDemo(event, '/v1/group/obligations', () => demoObligations);
  return { obligations };
};
