import { fetchOrDemo } from '#lib/server/api.ts';
import { demoIntercompany } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const invoices = await fetchOrDemo(event, '/v1/group/intercompany', () => demoIntercompany);
  return { invoices };
};
