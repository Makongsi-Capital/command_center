import { fail, redirect } from '@sveltejs/kit';
import { ApiError, apiPost, fetchOrDemo } from '#lib/server/api.ts';
import { demoUnits } from '#lib/server/demo.ts';
import { isDemoMode } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const units = await fetchOrDemo(event, '/v1/units', () => demoUnits);
  return { units };
};

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

export const actions: Actions = {
  create: async (event) => {
    const formData = await event.request.formData();
    const code = text(formData, 'code').toUpperCase();
    const name = text(formData, 'name');
    const type = text(formData, 'type');
    const status = text(formData, 'status') || 'PENDING';
    const appUrl = text(formData, 'app_url');
    const capabilities = text(formData, 'capabilities')
      .split(',')
      .map((capability) => capability.trim())
      .filter(Boolean);

    const values = {
      action: 'create',
      code,
      name,
      type,
      status,
      appUrl,
      capabilities: capabilities.join(', '),
    };

    if (!code || !name || !type) {
      return fail(422, { ...values, message: 'Kode, nama, dan jenis unit wajib diisi.' });
    }

    if (isDemoMode()) {
      return fail(400, { ...values, message: 'Mode demo: perubahan tidak disimpan.' });
    }

    try {
      await apiPost(event, '/v1/units', {
        code,
        name,
        type,
        status,
        app_url: appUrl,
        capabilities,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        return fail(error.status, { ...values, message: error.message });
      }
      throw error;
    }

    redirect(303, `/units/${code}`);
  },
};
