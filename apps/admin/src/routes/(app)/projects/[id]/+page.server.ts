import { error } from '@sveltejs/kit';
import { fetchOrDemo } from '#lib/server/api.ts';
import { demoProjects } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const projects = await fetchOrDemo(event, '/v1/group/projects', () => demoProjects);
  const project = projects.data.find((item) => item.id === event.params.id);

  if (!project) {
    error(404, `Proyek "${event.params.id}" tidak ditemukan.`);
  }

  return { project, demo: projects.demo, error: projects.error };
};
