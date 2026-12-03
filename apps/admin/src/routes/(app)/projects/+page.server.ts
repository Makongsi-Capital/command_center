import { fetchOrDemo } from '$lib/server/api';
import { demoProjects } from '$lib/server/demo';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const projects = await fetchOrDemo(event, '/v1/group/projects', () => demoProjects);
  return { projects };
};
