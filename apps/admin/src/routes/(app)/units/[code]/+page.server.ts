import { error, fail } from '@sveltejs/kit';
import { ApiError, apiPatch, fetchOrDemo } from '#lib/server/api.ts';
import {
  demoFinance,
  demoIntegrations,
  demoProjects,
  demoRequests,
  demoUnits,
} from '#lib/server/demo.ts';
import { isDemoMode } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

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

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

export const actions: Actions = {
  update: async (event) => {
    const formData = await event.request.formData();
    const name = text(formData, 'name');
    const type = text(formData, 'type');
    const status = text(formData, 'status');
    const appUrl = text(formData, 'app_url');
    const capabilities = text(formData, 'capabilities')
      .split(',')
      .map((capability) => capability.trim())
      .filter(Boolean);

    if (!name || !type) {
      return fail(422, { action: 'update', message: 'Nama dan jenis unit wajib diisi.' });
    }

    if (isDemoMode()) {
      return fail(400, { action: 'update', message: 'Mode demo: perubahan tidak disimpan.' });
    }

    try {
      await apiPatch(event, `/v1/units/${encodeURIComponent(event.params.code)}`, {
        name,
        type,
        status,
        app_url: appUrl,
        capabilities,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, { action: 'update', message: err.message });
      }
      throw err;
    }

    return { action: 'update', success: true, message: 'Unit berhasil diperbarui.' };
  },
};
