import { fetchOrDemo } from '#lib/server/api.ts';
import { demoFinance } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const finance = await fetchOrDemo(event, '/v1/group/finance', () => demoFinance);
  return { finance };
};
