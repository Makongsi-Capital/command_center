import { error } from '@sveltejs/kit';
import { fetchOrDemo } from '#lib/server/api.ts';
import {
  demoFinance,
  demoIntegrations,
  demoProjects,
  demoRequests,
  demoUnits,
} from '#lib/server/demo.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const [units, integrations, finance, projects, requests] = await Promise.all([
    fetchOrDemo(event, '/v1/units', () => demoUnits),
    fetchOrDemo(event, '/v1/integrations', () => demoIntegrations),
    fetchOrDemo(event, '/v1/group/finance', () => demoFinance),
    fetchOrDemo(event, '/v1/group/projects', () => demoProjects),
    fetchOrDemo(event, '/v1/requests', () => demoRequests),
  ]);

  const param = event.params.code.toLowerCase();
  const unit = units.data.find(
    (candidate) => candidate.code.toLowerCase() === param || candidate.slug === param,
  );

  if (!unit) {
    error(404, `Unit "${event.params.code}" tidak ditemukan di registry.`);
  }

  return {
    unit,
    integration: integrations.data.find((item) => item.unit_code === unit.code) ?? null,
    finance: finance.data.by_unit.find((row) => row.unit_code === unit.code) ?? null,
    projects: projects.data.filter((project) => project.units.includes(unit.code)),
    requests: requests.data.filter(
      (request) => request.from_unit === unit.code || request.to_unit === unit.code,
    ),
    demo: units.demo || integrations.demo,
    error: units.error ?? integrations.error,
  };
};
