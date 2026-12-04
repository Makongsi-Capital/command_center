import { error } from '@sveltejs/kit';
import { fetchOrDemo } from '#lib/server/api.ts';
import { demoRequests } from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const requests = await fetchOrDemo(event, '/v1/requests', () => demoRequests);
  const request = requests.data.find((item) => item.id === event.params.id);

  if (!request) {
    error(404, `Request "${event.params.id}" tidak ditemukan.`);
  }

  return { request, demo: requests.demo, error: requests.error };
};
