import { fetchOrDemo } from '#lib/server/api.ts';
import { demoProjects } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const projects = await fetchOrDemo(event, '/v1/group/projects', () => demoProjects);
  return { projects };
};
