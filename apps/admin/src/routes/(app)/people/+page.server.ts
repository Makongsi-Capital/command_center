import { fetchOrDemo } from '#lib/server/api.ts';
import { demoRoles, demoUsers } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const [users, roles] = await Promise.all([
    fetchOrDemo(event, '/v1/users', () => demoUsers),
    fetchOrDemo(event, '/v1/roles', () => demoRoles),
  ]);

  return { users, roles };
};
