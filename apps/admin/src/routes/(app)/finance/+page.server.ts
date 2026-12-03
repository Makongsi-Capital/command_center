import { fetchOrDemo } from '$lib/server/api';
import { demoFinance } from '$lib/server/demo';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const finance = await fetchOrDemo(event, '/v1/group/finance', () => demoFinance);
  return { finance };
};
