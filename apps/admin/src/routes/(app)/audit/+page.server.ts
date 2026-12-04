import { fetchOrDemo } from '#lib/server/api.ts';
import { demoAuditEntries } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const entries = await fetchOrDemo(event, '/v1/audit', () => demoAuditEntries);
  return { entries };
};
