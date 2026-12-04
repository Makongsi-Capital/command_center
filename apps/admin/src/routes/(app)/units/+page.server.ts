import { fetchOrDemo } from '#lib/server/api.ts';
import { demoUnits } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const units = await fetchOrDemo(event, '/v1/units', () => demoUnits);
  return { units };
};
