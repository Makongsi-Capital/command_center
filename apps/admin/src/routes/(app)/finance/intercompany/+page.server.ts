import { fetchOrDemo } from '$lib/server/api';
import { demoIntercompany } from '$lib/server/demo';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const invoices = await fetchOrDemo(event, '/v1/group/intercompany', () => demoIntercompany);
  return { invoices };
};
