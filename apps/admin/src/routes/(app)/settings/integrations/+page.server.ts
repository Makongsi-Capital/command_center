import { fail } from '@sveltejs/kit';
import { apiPost, fetchOrDemo } from '#lib/server/api.ts';
import { demoIntegrations } from '#lib/server/demo.ts';
import { isDemoMode } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const integrations = await fetchOrDemo(event, '/v1/integrations', () => demoIntegrations);
  return { integrations };
};

export const actions: Actions = {
  sync: async (event) => {
    const form = await event.request.formData();
    const unitCode = String(form.get('unit_code') ?? '').trim();

    if (!unitCode) {
      return fail(400, { success: false, message: 'Unit tidak valid.' });
    }

    if (isDemoMode()) {
      return {
        success: true,
        message: `Sinkronisasi ${unitCode} dijadwalkan (demo — tidak ada panggilan API).`,
      };
    }

    try {
      await apiPost(event, '/v1/integrations/sync', { unit_code: unitCode });
      return { success: true, message: `Sinkronisasi ${unitCode} berhasil dijadwalkan.` };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Sinkronisasi gagal.';
      return fail(502, { success: false, message });
    }
  },
};
